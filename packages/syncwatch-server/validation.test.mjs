import assert from 'node:assert/strict';
import test from 'node:test';
import { parseJoin } from './validation.ts';

test('rejects non-object join payloads without throwing', () => {
  for (const payload of [null, undefined, 'alice', 42]) {
    assert.deepEqual(parseJoin(payload), { error: 'socket_error_write_name' });
  }
});

test('reports the first missing field', () => {
  assert.deepEqual(parseJoin({}), { error: 'socket_error_write_name' });
  assert.deepEqual(parseJoin({ room: 'room' }), { error: 'socket_error_write_name' });
  assert.deepEqual(parseJoin({ name: 'alice' }), { error: 'socket_error_write_room' });
});

test('rejects non-string, empty and whitespace-only names and rooms', () => {
  for (const value of [null, 123, false, {}, [], '', ' \t ']) {
    assert.deepEqual(parseJoin({ name: value, room: 'room' }), {
      error: 'socket_error_write_name',
    });
    assert.deepEqual(parseJoin({ name: 'alice', room: value }), {
      error: 'socket_error_write_room',
    });
  }
});

test('accepts a single character for both name and room', () => {
  const user = { name: 'A', room: '1' };
  assert.deepEqual(parseJoin(user), user);
});

test('trims both fields and preserves internal spaces', () => {
  const user = parseJoin({ name: '  Alice B. ', room: '\tMovie  Night  ' });
  assert.deepEqual(user, { name: 'Alice B.', room: 'Movie  Night' });
});

test('accepts 24 characters after trimming both fields', () => {
  const value = 'a'.repeat(24);
  const padded = ` ${value} `;
  assert.deepEqual(parseJoin({ name: padded, room: padded }), { name: value, room: value });
});

test('rejects names and rooms longer than 24 characters after trimming', () => {
  const value = 'a'.repeat(25);
  assert.deepEqual(parseJoin({ name: value, room: 'room' }), { error: 'socket_error_name_length' });
  assert.deepEqual(parseJoin({ name: 'alice', room: value }), {
    error: 'socket_error_room_length',
  });
});
