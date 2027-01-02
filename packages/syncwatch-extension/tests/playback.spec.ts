import type { Page } from '@playwright/test';
import type { RoomEvent } from 'syncwatch-types';
import { ENV } from '../env';
import type { MessageToBackground, MessageToContent } from '../types/types';
import { expect, test } from './fixtures';

const sharedTime = 2;

async function mockRoom(page: Page) {
  const context = page.context();
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  const room = await worker.evaluateHandle(async (url) => {
    const [tab] = await browser.tabs.query({ url });
    const tabId = tab?.id;
    if (tabId === undefined) throw new Error('Video tab missing');

    const events: RoomEvent['type'][] = [];
    browser.runtime.onMessage.addListener((msg: MessageToBackground, sender) => {
      if (sender.tab?.id === tabId && msg.from === 'contentRoomEvent') events.push(msg.data.type);
    });

    return { tabId, events };
  }, page.url());

  function sendRemote(type: 'pause' | 'play') {
    const event: RoomEvent = {
      location: '-1',
      type,
      element: 0,
      currentTime: sharedTime,
      playbackRate: 1,
    };
    return room.evaluate(
      ({ tabId }, data) =>
        browser.tabs.sendMessage<MessageToContent>(tabId, { from: 'backgroundRoomEvent', data }),
      event,
    );
  }

  return { sendRemote, outgoingEvents: () => room.evaluate(({ events }) => events) };
}

async function openPlayer(page: Page, preload: 'auto' | 'none' = 'auto') {
  const url = new URL('/playback', ENV.TEST_PAGE_URL).href;
  await page.route(url, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<video muted preload="${preload}" src="/mediaevents/assets/trailer.mp4"></video>`,
    }),
  );
  await page.goto(url);
  const video = page.locator('video').first();
  if (preload === 'auto') await expect(video).toHaveJSProperty('readyState', 4);

  const { sendRemote, outgoingEvents } = await mockRoom(page);

  // Reproduce a streaming player's progress event before the browser fires playing.
  async function resumeWithProgress(phase: 'seeking' | 'canplay' | 'play') {
    await video.evaluate((video, phase) => {
      video.addEventListener(
        phase,
        () => {
          video.dispatchEvent(new Event('progress'));
          video.setAttribute('data-progress', phase);
        },
        { once: true },
      );
    }, phase);
    await sendRemote('play');
    await expect(video).toHaveAttribute('data-progress', phase);
  }

  function expectPlaybackToAdvance() {
    return expect
      .poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime))
      .toBeGreaterThan(sharedTime + 0.2);
  }

  return { video, sendRemote, outgoingEvents, resumeWithProgress, expectPlaybackToAdvance };
}

for (const phase of ['seeking', 'canplay'] as const) {
  test(`progress during ${phase} does not echo a remote resume`, async ({ page }) => {
    const player = await openPlayer(page);
    await player.sendRemote('pause');
    await expect(player.video).toHaveJSProperty('currentTime', sharedTime);
    await expect(player.video).toHaveJSProperty('seeking', false);

    await player.resumeWithProgress(phase);
    await player.expectPlaybackToAdvance();

    await player.video.evaluate((v: HTMLVideoElement) => v.pause());
    await expect.poll(player.outgoingEvents).toEqual(['pause']);
  });
}

test('preloading paused videos does not pause the room', async ({ page }) => {
  const { video, outgoingEvents } = await openPlayer(page);
  await video.evaluate(async (player: HTMLVideoElement) => {
    for (let i = 0; i < 12; i++) {
      const preview = player.cloneNode();
      document.body.append(preview);
      preview.dispatchEvent(new Event('progress'));
    }

    await player.play();
  });

  await expect.poll(outgoingEvents).toEqual(['play']);
});

test('a remote play that needs to buffer pauses and resumes the room', async ({ page }) => {
  const { resumeWithProgress, outgoingEvents } = await openPlayer(page, 'none');
  await resumeWithProgress('play');
  await expect.poll(outgoingEvents).toEqual(['pause', 'play']);
});

test('a new remote play can pause the room again while still buffering', async ({ page }) => {
  const player = await openPlayer(page, 'none');
  const load = Promise.withResolvers<void>();
  await page.route('**/trailer.mp4', async (route) => {
    await load.promise;
    await route.continue();
  });

  try {
    await player.resumeWithProgress('play');
    await expect.poll(player.outgoingEvents).toEqual(['pause']);

    await player.sendRemote('play');
    await player.video.dispatchEvent('progress');
  } finally {
    load.resolve();
  }

  await expect.poll(player.outgoingEvents).toEqual(['pause', 'pause', 'play']);
});

test('a local pause can interrupt a remote resume', async ({ page }) => {
  const { video, sendRemote, outgoingEvents } = await openPlayer(page);
  await video.evaluate((v: HTMLVideoElement) => {
    v.addEventListener('play', () => v.pause(), { once: true });
  });

  await sendRemote('play');
  await expect.poll(outgoingEvents).toEqual(['pause']);

  await video.evaluate((v: HTMLVideoElement) => v.play());
  await expect.poll(outgoingEvents).toEqual(['pause', 'play']);
});

test('a remote play only suppresses events from its own video', async ({ page }) => {
  const player = await openPlayer(page);
  await player.video.evaluate((first) => {
    const second = document.createElement('video');
    document.body.append(second);
    first.addEventListener('play', () => second.dispatchEvent(new Event('ratechange')), {
      once: true,
    });
  });

  await player.sendRemote('play');
  await player.expectPlaybackToAdvance();
  await expect.poll(player.outgoingEvents).toEqual(['ratechange']);
});
