import { type NetflixCommand, netflixMessageSource } from '@/types/netflix';

function getPlayer() {
  const playerApp = window.netflix?.appContext?.state?.playerApp;
  const videoPlayer = playerApp?.getAPI?.()?.videoPlayer;
  if (!videoPlayer) return;

  const [sessionId] = videoPlayer.getAllPlayerSessionIds();
  if (!sessionId) return;
  return videoPlayer.getVideoPlayerBySessionId(sessionId);
}

function isNetflixCommand(data: unknown): data is NetflixCommand {
  if (typeof data !== 'object' || data === null) return false;
  if (!('source' in data) || data.source !== netflixMessageSource || !('action' in data)) {
    return false;
  }

  switch (data.action) {
    case 'play':
    case 'pause':
      return true;
    case 'seek':
      return 'time' in data && Number.isFinite(data.time);
    case 'setPlaybackRate':
      return 'playbackRate' in data && Number.isFinite(data.playbackRate);
    default:
      return false;
  }
}

export default defineUnlistedScript(() => {
  window.addEventListener('message', ({ origin, data }: MessageEvent<unknown>) => {
    if (origin !== window.location.origin || !isNetflixCommand(data)) return;

    const player = getPlayer();
    if (!player) return;

    switch (data.action) {
      case 'play':
        player.play();
        break;
      case 'pause':
        player.pause();
        break;
      case 'seek':
        player.seek(data.time * 1000);
        break;
      case 'setPlaybackRate':
        player.setPlaybackRate(data.playbackRate);
        break;
    }
  });
});
