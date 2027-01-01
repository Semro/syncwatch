import { expect, test } from '@playwright/test';
import { io, type Socket } from 'socket.io-client';
import {
  type ClientToServerEvents,
  type ServerToClientsEvents,
  serverError,
  type UserList,
} from 'syncwatch-types';
import { ENV } from '../env';

type Client = Socket<ServerToClientsEvents, ClientToServerEvents>;

function nextUserList(socket: Client) {
  return new Promise<UserList>((resolve) => {
    socket.once('usersList', ({ list }) => resolve(list));
  });
}

test('an invalid join disconnects only the client that sent it', async () => {
  const room = `join-validation-${test.info().workerIndex}`;
  const options = { autoConnect: false, reconnection: false };
  const alice: Client = io(ENV.SERVER_URL, options);
  const invalid = io(ENV.SERVER_URL, options);
  const bob: Client = io(ENV.SERVER_URL, options);

  try {
    await test.step('Alice joins the room', async () => {
      const users = nextUserList(alice);
      alice.connect().emit('join', { name: 'Alice', room });
      expect(await users).toEqual(['Alice']);
    });

    await test.step('The server rejects a non-string name and disconnects that client', async () => {
      const error = new Promise((resolve) => invalid.once('error', resolve));
      const disconnected = new Promise((resolve) => invalid.once('disconnect', resolve));
      invalid.connect().emit('join', { name: 123, room });

      expect(await error).toBe(serverError.socket_error_write_name);
      expect(await disconnected).toBe('io server disconnect');
    });

    await test.step('Alice and Bob see each other when Bob joins the same room', async () => {
      const aliceUsers = nextUserList(alice);
      const bobUsers = nextUserList(bob);
      bob.connect().emit('join', { name: 'Bob', room });

      expect(await aliceUsers).toEqual(['Alice', 'Bob']);
      expect(await bobUsers).toEqual(['Alice', 'Bob']);
    });
  } finally {
    alice.disconnect();
    invalid.disconnect();
    bob.disconnect();
  }
});
