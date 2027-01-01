import type {
  BackgroundToPopupEvents,
  MessageArgs,
  MessageToBackground,
  PopupToBackgroundEvents,
} from '../types/types';

type PopupArgs = MessageArgs<PopupToBackgroundEvents>;

['popupShare'] satisfies PopupArgs;
['popupJoin', { data: { name: 'Alice', room: 'Movie' } }] satisfies PopupArgs;
['backgroundShare', { data: undefined }] satisfies MessageArgs<BackgroundToPopupEvents>;

// @ts-expect-error Joining requires a user.
['popupJoin'] satisfies PopupArgs;
// @ts-expect-error A video URL is not a user.
['popupJoin', { data: { url: 'https://example.com' } }] satisfies PopupArgs;
// @ts-expect-error Share takes no payload.
['popupShare', { data: {} }] satisfies PopupArgs;
// @ts-expect-error Only the content script sends playback errors.
['errorOnEvent'] satisfies PopupArgs;
// @ts-expect-error A status update is sent to the popup.
({ from: 'backgroundStatus', status: 'connect' }) satisfies MessageToBackground;
