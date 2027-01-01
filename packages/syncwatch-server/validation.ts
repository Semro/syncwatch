import { serverError } from 'syncwatch-types';

export function checkUserNameAndRoom(data: unknown) {
  if (typeof data !== 'object' || data === null) {
    return serverError.socket_error_write_name;
  }

  if (!('name' in data) || typeof data.name !== 'string' || !data.name.trim()) {
    return serverError.socket_error_write_name;
  }

  if (data.name.length < 2 || data.name.length > 24) {
    return serverError.socket_error_name_length;
  }

  if (!('room' in data) || typeof data.room !== 'string' || !data.room.trim()) {
    return serverError.socket_error_write_room;
  }

  if (data.room.length < 2 || data.room.length > 24) {
    return serverError.socket_error_room_length;
  }

  return null;
}
