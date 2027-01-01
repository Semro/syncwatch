export type NetflixCommand =
  | { action: 'play' }
  | { action: 'pause' }
  | { action: 'seek'; time: number }
  | { action: 'setPlaybackRate'; playbackRate: number };

export const netflixMessageSource = 'syncwatch';

interface NetflixPlayer {
  play(): void;
  pause(): void;
  seek(timeMs: number): void;
  setPlaybackRate(rate: number): void;
}

interface VideoPlayer {
  getAllPlayerSessionIds(): string[];
  getVideoPlayerBySessionId(sessionId: string): NetflixPlayer | undefined;
}

interface PlayerApp {
  getAPI?(): { videoPlayer?: VideoPlayer } | undefined;
}

declare global {
  interface Window {
    netflix?: {
      appContext?: {
        state?: { playerApp?: PlayerApp };
      };
    };
  }
}
