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
});

test('reports the first missing field', () => {
  assert.equal(checkUserNameAndRoom({}), 'socket_error_write_name');
  assert.equal(checkUserNameAndRoom({ room: 'room' }), 'socket_error_write_name');
  assert.equal(checkUserNameAndRoom({ name: 'alice' }), 'socket_error_write_room');
});

test('rejects non-string, empty and whitespace-only names and rooms', () => {
  for (const value of [null, 123, '', ' \t ']) {
    assert.equal(checkUserNameAndRoom({ name: value, room: 'room' }), 'socket_error_write_name');
    assert.equal(checkUserNameAndRoom({ name: 'alice', room: value }), 'socket_error_write_room');
  }
});

test('accepts names and rooms of 2 and 24 characters', () => {
  for (const length of [2, 24]) {
    const value = 'a'.repeat(length);
    assert.equal(checkUserNameAndRoom({ name: value, room: value }), null);
  }
});

test('rejects names and rooms of 1 and 25 characters', () => {
  for (const length of [1, 25]) {
    const value = 'a'.repeat(length);
    assert.equal(checkUserNameAndRoom({ name: value, room: 'room' }), 'socket_error_name_length');
    assert.equal(checkUserNameAndRoom({ name: 'alice', room: value }), 'socket_error_room_length');
  }
});

test('counts surrounding spaces toward the length of non-blank fields', () => {
  assert.equal(checkUserNameAndRoom({ name: ' a', room: 'b ' }), null);
});
