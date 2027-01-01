import type { JSHandle, Page } from '@playwright/test';
import type { RoomEvent } from 'syncwatch-types';
import type { MessageToContent } from '../types/types';
import { expect, test } from './fixtures';

const netflixUrl = 'https://www.netflix.com/watch/1';

const mockNetflixPlayer = (page: Page) => {
  return page.evaluateHandle(() => {
    const calls: string[] = [];

    const player = {
      play: () => calls.push('play()'),
      pause: () => calls.push('pause()'),
      seek: (timeMs: number) => calls.push(`seek(${timeMs})`),
      setPlaybackRate: (rate: number) => calls.push(`setPlaybackRate(${rate})`),
    };

    const videoPlayer = {
      getAllPlayerSessionIds: () => ['session'],
      getVideoPlayerBySessionId: (id: string) => (id === 'session' ? player : undefined),
    };

    const playerApp = {
      getAPI: () => ({ videoPlayer }),
    };

    window.netflix = {
      appContext: {
        state: { playerApp },
      },
    };

    return calls;
  });
};

const sendRoomEvent = async (page: Page, event: RoomEvent) => {
  const [worker] = page.context().serviceWorkers();
  if (!worker) throw new Error('Extension service worker missing');

  await worker.evaluate(
    async ({ url, event }) => {
      const [tab] = await browser.tabs.query({ url });
      if (tab?.id === undefined) throw new Error('Netflix tab missing');

      await browser.tabs.sendMessage<MessageToContent>(tab.id, {
        from: 'backgroundRoomEvent',
        data: event,
      });
    },
    { url: page.url(), event },
  );
};

const expectPlayerCalls = async (calls: JSHandle<string[]>, expected: string[]) => {
  await expect.poll(() => calls.jsonValue()).toEqual(expected);

  await calls.evaluate((calls) => {
    calls.length = 0;
  });
};

test('Netflix playback', async ({ page, extensionId }) => {
  const errors: Error[] = [];
  page.on('pageerror', (error) => errors.push(error));

  const playerCalls = await test.step('Open a Netflix video', async () => {
    await page.route('https://www.netflix.com/**', (route) =>
      route.fulfill({ contentType: 'text/html', body: '<!doctype html><body></body>' }),
    );

    const scriptLoaded = page.waitForEvent(
      'requestfinished',
      (request) => request.url() === `chrome-extension://${extensionId}/netflix.js`,
    );

    await page.goto(netflixUrl);
    await scriptLoaded;

    return mockNetflixPlayer(page);
  });

  await test.step('Seek to the shared position before playing', async () => {
    const eventPlay = {
      location: '-1',
      type: 'play',
      element: 0,
      currentTime: 2.5,
      playbackRate: 1,
    } as const satisfies RoomEvent;

    await sendRoomEvent(page, eventPlay);
    await expectPlayerCalls(playerCalls, ['setPlaybackRate(1)', 'seek(2500)', 'play()']);
  });

  await test.step('Pause before seeking to the shared position', async () => {
    const eventPause = {
      location: '-1',
      type: 'pause',
      element: 0,
      currentTime: 4,
      playbackRate: 1,
    } as const satisfies RoomEvent;

    await sendRoomEvent(page, eventPause);
    await expectPlayerCalls(playerCalls, ['setPlaybackRate(1)', 'pause()', 'seek(4000)']);
  });

  await test.step('Seek while paused', async () => {
    const eventSeekWhenPaused = {
      location: '-1',
      type: 'seeked',
      element: 0,
      currentTime: 7,
      playbackRate: 1,
    } as const satisfies RoomEvent;

    await sendRoomEvent(page, eventSeekWhenPaused);
    await expectPlayerCalls(playerCalls, ['setPlaybackRate(1)', 'seek(7000)']);
  });

  await test.step('Change playback speed without seeking', async () => {
    const eventChangePlaybackRate = {
      location: '-1',
      type: 'ratechange',
      element: 0,
      currentTime: 7,
      playbackRate: 1.5,
    } as const satisfies RoomEvent;

    await sendRoomEvent(page, eventChangePlaybackRate);
    await expectPlayerCalls(playerCalls, ['setPlaybackRate(1.5)']);
  });

  await test.step('Ignore unrelated messages and invalid player commands', async () => {
    await page.evaluate(() => {
      const dispatchMessage = (data: unknown) => {
        const message = new MessageEvent('message', {
          source: window,
          origin: location.origin,
          data,
        });

        window.dispatchEvent(message);
      };

      dispatchMessage({ action: 'play' });
      dispatchMessage({ source: 'syncwatch', action: 'seek', time: 'invalid' });
      dispatchMessage({ source: 'syncwatch', action: 'setPlaybackRate' });
    });

    expect(await playerCalls.jsonValue()).toEqual([]);
  });

  expect(errors).toEqual([]);
});
