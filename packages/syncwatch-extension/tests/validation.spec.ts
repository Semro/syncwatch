import { io, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientsEvents, UserList } from 'syncwatch-types';
import { ENV } from '../env';
import { expect, test } from './fixtures';

test('trimmed names and rooms can be a single character', async ({ page, extensionId }) => {
  const name = page.locator('#input-name');
  const room = page.locator('#input-room');

  await test.step('Set the test server URL', async () => {
    await page.goto(`chrome-extension://${extensionId}/options.html`);
    await page.locator('#input-server-url').fill(ENV.SERVER_URL);
    await page.getByRole('button', { name: 'save' }).click();
    await expect(page.getByText('Options saved', { exact: true })).toBeVisible();
  });

  await test.step('Connect with spaces around both fields', async () => {
    await page.goto(`chrome-extension://${extensionId}/popup.html`);
    await name.fill(' A ');
    await room.fill(' 1 ');
    await page.getByRole('button', { name: 'connect' }).click();

    await expect(name).toHaveValue('A');
    await expect(room).toHaveValue('1');
    await expect(page.getByTestId('users-list')).toHaveText('A');
  });

  await test.step('Reload the popup and check the saved values', async () => {
    await page.reload();
    await expect(name).toHaveValue('A');
    await expect(room).toHaveValue('1');
  });

  await test.step('Join the same room from a client that sends untrimmed values', async () => {
    const socket: Socket<ServerToClientsEvents, ClientToServerEvents> = io(ENV.SERVER_URL, {
      reconnection: false,
    });

    try {
      const users = new Promise<UserList>((resolve) => {
        socket.once('usersList', ({ list }) => resolve(list));
      });
      socket.emit('join', { name: ' B ', room: ' 1 ' });
      expect(await users).toEqual(['A', 'B']);
    } finally {
      socket.disconnect();
    }
  });
});
