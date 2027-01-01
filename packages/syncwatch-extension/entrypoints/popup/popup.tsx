import React, { useEffect, useState } from 'react';
import ReactDOM from 'react-dom/client';

import '@/css/theme.css';
import '@gravity-ui/uikit/styles/styles.css';

import { Button, Flex, Link, Text, TextInput, ThemeProvider } from '@gravity-ui/uikit';
import type { Share, User, UserList } from 'syncwatch-types';
import type { MessageArgs, MessageToPopup, PopupToBackgroundEvents } from '@/types/types';

function sendToBackground(...[from, payload]: MessageArgs<PopupToBackgroundEvents>) {
  browser.runtime.sendMessage({ ...payload, from });
}

function getFaviconFromUrl(url: string) {
  return `${new URL('favicon.ico', new URL(url).origin)}`;
}

function Popup() {
  const [connectButtonValue, setConnectButtonValue] = useState(
    browser.i18n.getMessage('popup_button_disconnect'),
  );
  const [connectionStatus, setConnectionStatus] = useState('');
  const [connectionError, setConnectionError] = useState('');
  const [share, setShare] = useState<Share | undefined>(undefined);
  const [user, setUser] = useState<User | undefined>(undefined);
  const [users, setUsers] = useState<UserList>([]);

  const isConnected = connectButtonValue === browser.i18n.getMessage('popup_button_disconnect');

  function onClickShare() {
    sendToBackground('popupShare');
  }

  function onClickVideoLink(event: React.MouseEvent<HTMLAnchorElement, MouseEvent>) {
    if (share) {
      sendToBackground('popupOpenVideo', { data: { url: share.url } });
    }
    event.preventDefault();
  }

  function onClickConnect() {
    if (isConnected) {
      sendToBackground('popupDisconnect');
    } else if (user) {
      const trimmedUser = { name: user.name.trim(), room: user.room.trim() };
      setUser(trimmedUser);
      sendToBackground('popupJoin', { data: trimmedUser });
      setConnectButtonValue(`${browser.i18n.getMessage('popup_button_connecting')}...`);
      setConnectionError('');
    }
  }

  function onRuntimeMessage(msg: MessageToPopup) {
    if (msg.from === 'backgroundStatus') {
      if (msg.status === 'connect') {
        setConnectButtonValue(browser.i18n.getMessage('popup_button_disconnect'));
      } else {
        setConnectButtonValue(browser.i18n.getMessage('popup_button_connect'));
        setUsers([]);
        setShare(undefined);
      }
      setConnectionStatus(
        browser.i18n.getMessage(
          msg.status === 'connecting...' ? 'popup_button_connecting' : `socket_event_${msg.status}`,
        ),
      );
    }
    if (msg.from === 'backgroundShare') {
      if (msg.data) {
        setShare(msg.data);
      }
    }
    if (msg.from === 'backgroundSendUsersList') {
      setUsers(msg.list);
    }
    if (msg.from === 'backgroundSendError') {
      setConnectionError(browser.i18n.getMessage(msg.error));
    }
    if (msg.from === 'backgroundSendUser') {
      setUser(msg.data);
    }
  }

  useEffect(() => {
    browser.runtime.onMessage.addListener(onRuntimeMessage);

    sendToBackground('popupGetUser');
    sendToBackground('popupGetStatus');
    sendToBackground('popupGetUsersList');
    sendToBackground('popupGetShare');

    return () => {
      browser.runtime.onMessage.removeListener(onRuntimeMessage);
    };
  }, []);

  return (
    <Flex direction="column" width="240px" gap="spacing-2" data-testId="screenshot">
      <Flex justifyContent={'center'}>
        <Text variant="header-2">syncwatch</Text>
      </Flex>
      <TextInput
        name="name"
        value={user?.name ?? ''}
        placeholder={browser.i18n.getMessage('popup_input_name')}
        onChange={(ev) => user && setUser({ ...user, name: ev.target.value })}
        id="input-name"
      />
      <TextInput
        name="room"
        value={user?.room ?? ''}
        placeholder={browser.i18n.getMessage('popup_input_room')}
        onChange={(ev) => user && setUser({ ...user, room: ev.target.value })}
        id="input-room"
      />
      {connectionError && <Text color="danger-heavy">{connectionError}</Text>}
      {isConnected && (
        <>
          {
            <Button name="share" onClick={onClickShare}>
              {browser.i18n.getMessage('popup_button_share').toLocaleLowerCase()}
            </Button>
          }
          {share && (
            <Link href={share.url} target="_blank" onClick={onClickVideoLink} data-testId="shared">
              <Flex alignItems="center" gap="spacing-2">
                <img src={getFaviconFromUrl(share.url)} width="16px" height="16px" />
                <Text variant="body-2" ellipsisLines={2}>
                  {share.title}
                </Text>
              </Flex>
            </Link>
          )}
          {users.length > 0 && (
            <Flex direction="column" gap="spacing-1">
              <Text variant="body-2">
                {`${browser.i18n.getMessage('popup_usersInRoom')}:`.toLocaleLowerCase()}
              </Text>
              <Flex marginInlineStart="spacing-4" direction="column" data-testId="users-list">
                {users.map((user) => (
                  <Flex key={user}>
                    <Text>{user}</Text>
                  </Flex>
                ))}
              </Flex>
            </Flex>
          )}
        </>
      )}
      <Text variant="body-2" data-testId="status">
        {`${browser.i18n.getMessage('popup_status')}: ${connectionStatus}`.toLocaleLowerCase()}
      </Text>
      <Button width={'max'} view="action" name="connect" onClick={onClickConnect}>
        {connectButtonValue.toLocaleLowerCase()}
      </Button>
    </Flex>
  );
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ThemeProvider>
      <Popup />
    </ThemeProvider>
  </React.StrictMode>,
);
