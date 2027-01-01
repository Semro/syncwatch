import { applyRoomEvent, handleVideoEvent, type VideoEvent, videoEvents } from '@/lib/playback';
import type { ContentToBackgroundEvents, MessageArgs, MessageToContent } from '@/types/types';

// Room locations start at -1 for the top window and append each nested frame's index.
function frameLocation(frame: Window): string {
  if (frame === frame.parent) return '-1';

  const siblings = frame.parent.frames;
  for (let i = 0; i < siblings.length; i++) {
    if (siblings[i] === frame) return `${frameLocation(frame.parent)}${i}`;
  }
  throw new Error('Could not find the current frame in its parent');
}

export default defineContentScript({
  matches: ['<all_urls>'],
  allFrames: true,
  runAt: 'document_end',

  main(ctx): void {
    const videos = document.getElementsByTagName('video');

    function sendToBackground(...[from, payload]: MessageArgs<ContentToBackgroundEvents>): void {
      if (ctx.isInvalid) return;
      browser.runtime.sendMessage({ ...payload, from });
    }

    function onVideoEvent({ target }: Event, eventType: VideoEvent): void {
      if (!(target instanceof HTMLVideoElement)) return;
      const type = handleVideoEvent(target, eventType);
      if (!type) return;

      sendToBackground('contentRoomEvent', {
        data: {
          type,
          location: frameLocation(window),
          element: Array.from(videos).indexOf(target),
          currentTime: target.currentTime,
          playbackRate: target.playbackRate,
        },
      });
    }

    function onRoomMessage({ from, data }: MessageToContent): void {
      if (from !== 'backgroundRoomEvent' || data.location !== frameLocation(window)) return;

      applyRoomEvent(videos[data.element], data).catch((error: unknown): void => {
        if (error instanceof DOMException && error.name === 'NotAllowedError') {
          sendToBackground('errorOnEvent');
        }
      });
    }

    // Media events don't bubble. Capturing on the document also covers newly added videos.
    for (const type of videoEvents) {
      ctx.addEventListener(document, type, (event): void => onVideoEvent(event, type), {
        capture: true,
      });
    }

    browser.runtime.onMessage.addListener(onRoomMessage);
    ctx.onInvalidated((): void => browser.runtime.onMessage.removeListener(onRoomMessage));
  },
});
