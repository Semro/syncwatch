import { type ErrorEventSocket, serverError, type User } from 'syncwatch-types';

const maxLength = 24;

export function parseJoin(data: unknown): User | { error: ErrorEventSocket } {
  if (typeof data !== 'object' || data === null) {
    return { error: serverError.socket_error_write_name };
  }

  const name = 'name' in data && typeof data.name === 'string' ? data.name.trim() : '';
  if (!name) {
    return { error: serverError.socket_error_write_name };
  }

  if (name.length > maxLength) {
    return { error: serverError.socket_error_name_length };
  }

  const room = 'room' in data && typeof data.room === 'string' ? data.room.trim() : '';
  if (!room) {
    return { error: serverError.socket_error_write_room };
  }

  if (room.length > maxLength) {
    return { error: serverError.socket_error_room_length };
  }

  return { name, room };
}
