import assert from 'node:assert/strict';
import test from 'node:test';
import { checkUserNameAndRoom } from './validation.ts';

test('accepts a valid join payload', () => {
  assert.equal(checkUserNameAndRoom({ name: 'alice', room: 'room' }), null);
});

test('rejects non-object join payloads without throwing', () => {
  assert.equal(checkUserNameAndRoom(null), 'socket_error_write_name');
  assert.equal(checkUserNameAndRoom(undefined), 'socket_error_write_name');
  assert.equal(checkUserNameAndRoom('alice'), 'socket_error_write_name');
  assert.equal(checkUserNameAndRoom(42), 'socket_error_write_name');
  assert.equal(checkUserNameAndRoom({}), 'socket_error_write_name');
});

test('rejects join payloads with non-string fields without throwing', () => {
  assert.equal(checkUserNameAndRoom({ name: 123, room: 'room' }), 'socket_error_write_name');
  assert.equal(checkUserNameAndRoom({ name: 'alice', room: 123 }), 'socket_error_write_room');
  assert.equal(checkUserNameAndRoom({ name: 'alice', room: null }), 'socket_error_write_room');
});

test('keeps existing validation errors for strings', () => {
  assert.equal(checkUserNameAndRoom({ name: 'a', room: 'room' }), 'socket_error_name_length');
  assert.equal(checkUserNameAndRoom({ name: 'alice', room: 'a' }), 'socket_error_room_length');
  assert.equal(checkUserNameAndRoom({ name: '   ', room: 'room' }), 'socket_error_write_name');
});
