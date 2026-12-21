import { serverError } from 'syncwatch-types';
import type { User } from 'syncwatch-types';

export function checkUserNameAndRoom(data: unknown) {
  if (typeof data !== 'object' || data === null) return serverError['socket_error_write_name'];

  const { name, room } = data as Partial<Record<keyof User, unknown>>;

  if (typeof name !== 'string' || name.trim() === '') return serverError['socket_error_write_name'];
  if (name.length < 2 || name.length > 24) return serverError['socket_error_name_length'];
  if (typeof room !== 'string' || room.trim() === '') return serverError['socket_error_write_room'];
  if (room.length < 2 || room.length > 24) return serverError['socket_error_room_length'];
  return null;
}
