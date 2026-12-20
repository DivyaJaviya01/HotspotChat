/**
 * Wire protocol shared by the host (server) and every client.
 * All frames are JSON strings sent over a WebSocket.
 */

export const SERVER_PORT = 3000;

/** Room the host lands in automatically, so there is never an empty lobby. */
export const DEFAULT_ROOM = 'General';

/** Max messages kept in memory per room on the host. */
export const MAX_HISTORY_PER_ROOM = 500;

export interface Message {
  id: string;
  username: string;
  room: string;
  text: string;
  timestamp: number;
  isSystem?: boolean;
}

export interface User {
  username: string;
  connectionId?: string;
}

export interface RoomInfo {
  name: string;
  memberCount: number;
  hasPassword: boolean;
}

// ─── Client → Server ──────────────────────────────────────────────────────────

export type ClientFrame =
  | { type: 'get_rooms' }
  | { type: 'create_room'; roomName: string; password?: string }
  | { type: 'join'; username: string; room: string; password?: string }
  | { type: 'leave_room' }
  | { type: 'delete_room'; roomName: string }
  | { type: 'send_message'; username?: string; room?: string; text: string }
  | { type: 'typing_start' | 'typing_stop'; username?: string; room?: string };

// ─── Server → Client ──────────────────────────────────────────────────────────

export type ServerFrame =
  | { type: 'rooms_list'; data: RoomInfo[] }
  | { type: 'room_created'; data: { room: string } }
  | { type: 'room_error'; data: { message: string } }
  | { type: 'join_error'; data: { message: string } }
  | { type: 'message_history'; data: Message[] }
  | { type: 'receive_message'; data: Message }
  | { type: 'users_list'; data: User[] }
  | { type: 'force_leave_room'; data: Record<string, never> }
  | { type: 'typing_start' | 'typing_stop'; username: string };

export const encode = (frame: ClientFrame | ServerFrame): string => JSON.stringify(frame);

/** Parse a raw frame; returns null for anything that isn't a JSON object with a string `type`. */
export function decode<T extends { type: string }>(raw: string): T | null {
  try {
    const value = JSON.parse(raw);
    if (value && typeof value === 'object' && typeof value.type === 'string') {
      return value as T;
    }
  } catch {
    // fall through
  }
  return null;
}
