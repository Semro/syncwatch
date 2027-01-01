import type {
  ErrorEventSocket,
  RoomEvent,
  ServerToClientsEvents,
  Share,
  SocketEvent,
  User,
} from 'syncwatch-types';
import type { Browser } from 'wxt/browser';

export interface ChromeTab extends Browser.tabs.Tab {
  id: NonNullable<Browser.tabs.Tab['id']>;
  // Always present, as manifest includes "tabs" persmission
  title: NonNullable<Browser.tabs.Tab['title']>;
  // Always present, as manifest includes "tabs" persmission
  url: NonNullable<Browser.tabs.Tab['url']>;
}

export type ConnectionStatus = SocketEvent | 'connecting...';

export type PopupToBackgroundEvents = {
  popupJoin: (msg: { data: User }) => void;
  popupShare: () => void;
  popupOpenVideo: (msg: { data: Pick<Share, 'url'> }) => void;
  popupGetUser: () => void;
  popupGetStatus: () => void;
  popupGetUsersList: () => void;
  popupGetShare: () => void;
  popupDisconnect: () => void;
};

export type ContentToBackgroundEvents = {
  contentRoomEvent: (msg: { data: RoomEvent }) => void;
  errorOnEvent: () => void;
};

export type BackgroundToPopupEvents = {
  backgroundStatus: (msg: { status: ConnectionStatus }) => void;
  backgroundShare: (msg: { data: Share | undefined }) => void;
  backgroundSendUsersList: ServerToClientsEvents['usersList'];
  backgroundSendError: (msg: { error: ErrorEventSocket }) => void;
  backgroundSendUser: (msg: { data: User }) => void;
};

export type BackgroundToContentEvents = {
  backgroundRoomEvent: ContentToBackgroundEvents['contentRoomEvent'];
};

type EventMap = Record<string, (payload: never) => void>;

// Keep each event paired with its own arguments, including events with no payload.
export type MessageArgs<Events extends EventMap> = {
  [Event in keyof Events]: [from: Event, ...Parameters<Events[Event]>];
}[keyof Events];

type RuntimeMessage<Events extends EventMap> = {
  [Event in keyof Events]: { from: Event } & (Parameters<Events[Event]> extends [infer Payload]
    ? Payload
    : {});
}[keyof Events];
export type MessageToBackground = RuntimeMessage<
  ContentToBackgroundEvents & PopupToBackgroundEvents
>;
export type MessageToPopup = RuntimeMessage<BackgroundToPopupEvents>;
export type MessageToContent = RuntimeMessage<BackgroundToContentEvents>;
