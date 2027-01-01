import type { RoomEvent } from 'syncwatch-types';
import { type NetflixCommand, netflixMessageSource } from '@/types/netflix';

export const videoEvents = ['playing', 'pause', 'seeked', 'ratechange', 'progress'] as const;
export type VideoEvent = (typeof videoEvents)[number];

// Ignore events caused by a room command until the browser finishes applying it.
type PendingCommand = { completesOn: 'playing'; wasBuffered: boolean } | { completesOn: 'seeked' };

interface VideoState {
  pendingCommand?: PendingCommand;
  syncedRate?: number;
  buffering: boolean;
}

const videoStates = new WeakMap<HTMLVideoElement, VideoState>();

function getVideoState(video: HTMLVideoElement): VideoState {
  let state = videoStates.get(video);
  if (!state) {
    state = { buffering: false };
    videoStates.set(video, state);
  }
  return state;
}

function isBuffered(ranges: TimeRanges, time: number): boolean {
  for (let i = 0; i < ranges.length; i++) {
    if (ranges.start(i) <= time && time < ranges.end(i)) return true;
  }
  return false;
}

function trackRoomCommand(
  video: HTMLVideoElement,
  state: VideoState,
  type: Exclude<RoomEvent['type'], 'ratechange'>,
  currentTime: number,
): PendingCommand {
  let command: PendingCommand;
  if (type === 'play') {
    // The room resumed, so an ongoing stall needs to pause it again.
    state.buffering = false;
    command = {
      completesOn: 'playing',
      wasBuffered: isBuffered(video.buffered, currentTime),
    };
  } else {
    // A remote pause also sets currentTime, so wait for the seek to finish.
    command = { completesOn: 'seeked' };
  }
  state.pendingCommand = command;
  return command;
}

function cancelRemotePlay(video: HTMLVideoElement, state: VideoState): void {
  // The seek started by play can finish after play itself was cancelled.
  state.pendingCommand = video.seeking ? { completesOn: 'seeked' } : undefined;
}

// Room commands supply a rate. Browser events report the video's current rate.
function syncPlaybackRate(
  video: HTMLVideoElement,
  state: VideoState,
  roomRate?: number,
): 'ratechange' | undefined {
  const fromRoom = roomRate !== undefined;
  if (fromRoom) {
    if (video.playbackRate === roomRate) return;
    video.playbackRate = roomRate;
  }

  // Multiple queued ratechange events can all report the latest speed.
  if (state.syncedRate === video.playbackRate) return;
  state.syncedRate = video.playbackRate;
  return fromRoom ? undefined : 'ratechange';
}

export async function applyRoomEvent(
  video: HTMLVideoElement | undefined,
  event: RoomEvent,
): Promise<void> {
  // The Netflix player can receive commands before its video element exists.
  if (isNetflix) return applyNetflixEvent(event);
  if (!video) return;

  const state = getVideoState(video);
  syncPlaybackRate(video, state, event.playbackRate);
  if (event.type === 'ratechange') return;

  const command = trackRoomCommand(video, state, event.type, event.currentTime);
  video.currentTime = event.currentTime;

  if (event.type === 'pause') video.pause();
  if (event.type !== 'play') return;

  try {
    await video.play();
  } catch (error) {
    // A newer command may have arrived while play() was pending.
    if (state.pendingCommand === command) cancelRemotePlay(video, state);
    throw error;
  }
}

// Netflix controls a player session independently of the sender's video index.
// Keep its existing frame-wide event handling separate from per-video commands.
const isNetflix = window.location.host === 'www.netflix.com';
let pendingNetflixResponse: VideoEvent | undefined;
let netflixLoading = false;

function applyNetflixEvent({ type, currentTime, playbackRate }: RoomEvent): void {
  function send(command: NetflixCommand): void {
    window.postMessage({ ...command, source: netflixMessageSource }, window.location.origin);
  }

  pendingNetflixResponse = type === 'play' ? 'playing' : type === 'pause' ? 'seeked' : type;
  send({ action: 'setPlaybackRate', playbackRate });
  if (type === 'ratechange') return;

  if (type === 'pause') send({ action: 'pause' });
  send({ action: 'seek', time: currentTime });
  if (type === 'play') send({ action: 'play' });
}

function handleNetflixEvent(
  video: HTMLVideoElement,
  type: VideoEvent,
): RoomEvent['type'] | undefined {
  if (pendingNetflixResponse) {
    const playProgress = pendingNetflixResponse === 'playing' && type === 'progress';
    if (type === pendingNetflixResponse || playProgress) pendingNetflixResponse = undefined;
    if (!playProgress) return;
  }
  if (type === 'progress') {
    const wasLoading = netflixLoading;
    netflixLoading = video.readyState < HTMLMediaElement.HAVE_FUTURE_DATA;
    if (netflixLoading && !wasLoading) return 'pause';
    return;
  }
  if (type === 'seeked' && !video.paused) return;
  return type === 'playing' ? 'play' : type;
}

// Return a room event type only when the change should be shared.
export function handleVideoEvent(
  video: HTMLVideoElement,
  type: VideoEvent,
): RoomEvent['type'] | undefined {
  if (isNetflix) return handleNetflixEvent(video, type);
  const state = getVideoState(video);

  if (type === 'ratechange') return syncPlaybackRate(video, state);
  if (type === 'progress') return handleBuffering(video, state);
  if (type === 'playing' || type === 'pause') state.buffering = false;

  // A local pause interrupts a remote resume and must still reach the room.
  const pending = state.pendingCommand;
  if (type === 'pause' && pending?.completesOn === 'playing' && video.paused) {
    cancelRemotePlay(video, state);
    return 'pause';
  }

  if (pending) {
    if (type === pending.completesOn) state.pendingCommand = undefined;
    return;
  }

  // During playback the browser sends playing after a seek.
  if (type === 'seeked' && !video.paused) return;
  return type === 'playing' ? 'play' : type;
}

function handleBuffering(video: HTMLVideoElement, state: VideoState): 'pause' | undefined {
  const pending = state.pendingCommand;
  if (pending && pending.completesOn !== 'playing') return;
  // A seek within buffered data can temporarily lower readyState without stalling.
  if (pending?.wasBuffered && video.seeking) return;

  if (video.paused || video.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) {
    state.buffering = false;
    return;
  }
  if (state.buffering) return;

  // Pause the room once and let the next playing event resume it.
  state.buffering = true;
  state.pendingCommand = undefined;
  return 'pause';
}
