import {
  ClientFrame,
  MAX_HISTORY_PER_ROOM,
  Message,
  RoomInfo,
  ServerFrame,
  User,
  decode,
  encode,
} from '../protocol';

export type SendFn = (connectionId: string, payload: string) => void;

interface Member {
  username: string;
  room: string;
}

interface RoomState {
  password?: string;
  /** Connection that created the room. Cleared if that connection disconnects. */
  ownerId?: string;
}

export interface ChatServerOptions {
  now?: () => number;
  randomId?: () => string;
  maxHistory?: number;
}

/**
 * Room/message logic for the host device.
 *
 * Pure TypeScript with no React Native imports: the native WebSocket server
 * only feeds it raw frames and a `send` function, so it can be unit-tested
 * with fake connections.
 *
 * Identity is always taken from the server's own record of a connection
 * (set on `join`), never from fields a client puts in later frames, so a
 * client cannot post as another user or into a room it hasn't joined.
 */
export class ChatServer {
  /** Every open connection, including ones still in the lobby. */
  private connections = new Set<string>();
  private members = new Map<string, Member>();
  private rooms = new Map<string, RoomState>();
  private history = new Map<string, Message[]>();
  private readonly now: () => number;
  private readonly randomId: () => string;
  private readonly maxHistory: number;

  constructor(private readonly send: SendFn, options: ChatServerOptions = {}) {
    this.now = options.now ?? Date.now;
    this.randomId = options.randomId ?? (() => Math.random().toString(36).slice(2, 8));
    this.maxHistory = options.maxHistory ?? MAX_HISTORY_PER_ROOM;
  }

  // ─── Public API ─────────────────────────────────────────────────────────────

  /** Handle one raw frame from a connection. Malformed frames are ignored. */
  handleRaw(connectionId: string, raw: string): void {
    const frame = decode<ClientFrame>(raw);
    if (frame) {
      this.handleFrame(connectionId, frame);
    }
  }

  handleFrame(connectionId: string, frame: ClientFrame): void {
    switch (frame.type) {
      case 'get_rooms':
        this.sendTo(connectionId, { type: 'rooms_list', data: this.roomsList() });
        return;
      case 'create_room':
        this.createRoom(connectionId, frame.roomName, frame.password);
        return;
      case 'join':
        this.join(connectionId, frame.username, frame.room, frame.password);
        return;
      case 'leave_room':
        this.leave(connectionId);
        return;
      case 'delete_room':
        this.deleteRoom(connectionId, frame.roomName);
        return;
      case 'send_message':
        this.postMessage(connectionId, frame.text);
        return;
      case 'typing_start':
      case 'typing_stop':
        this.relayTyping(connectionId, frame.type);
        return;
    }
  }

  /** Call when a socket opens, so lobby clients receive live room-list updates. */
  handleConnect(connectionId: string): void {
    this.connections.add(connectionId);
  }

  /** Call when a socket closes. */
  handleDisconnect(connectionId: string): void {
    this.connections.delete(connectionId);
    this.leave(connectionId);
    this.releaseOwnedRooms(connectionId);
  }

  roomsList(): RoomInfo[] {
    const list: RoomInfo[] = [];
    this.rooms.forEach((state, name) => {
      list.push({ name, memberCount: this.membersOf(name).length, hasPassword: !!state.password });
    });
    return list;
  }

  historyOf(room: string): Message[] {
    return [...(this.history.get(room) ?? [])];
  }

  // ─── Handlers ───────────────────────────────────────────────────────────────

  private createRoom(connectionId: string, rawName: unknown, rawPassword: unknown): void {
    const name = typeof rawName === 'string' ? rawName.trim() : '';
    if (!name) {
      this.sendTo(connectionId, { type: 'room_error', data: { message: 'Room name cannot be empty.' } });
      return;
    }
    if (this.rooms.has(name)) {
      this.sendTo(connectionId, { type: 'room_error', data: { message: 'Room already exists.' } });
      return;
    }
    const password = typeof rawPassword === 'string' && rawPassword ? rawPassword : undefined;
    this.rooms.set(name, { password, ownerId: connectionId });
    this.sendTo(connectionId, { type: 'room_created', data: { room: name } });
    this.broadcastRooms();
  }

  private join(connectionId: string, rawUsername: unknown, room: unknown, password: unknown): void {
    const username = typeof rawUsername === 'string' ? rawUsername.trim() : '';
    if (!username) {
      this.sendTo(connectionId, { type: 'join_error', data: { message: 'Username cannot be empty.' } });
      return;
    }
    if (typeof room !== 'string' || !this.rooms.has(room)) {
      this.sendTo(connectionId, { type: 'join_error', data: { message: 'Room does not exist.' } });
      return;
    }
    const state = this.rooms.get(room)!;
    if (state.password && state.password !== password) {
      this.sendTo(connectionId, { type: 'join_error', data: { message: 'Wrong password.' } });
      return;
    }

    // Switching rooms on the same connection: leave the old one first.
    const current = this.members.get(connectionId);
    if (current && current.room !== room) {
      this.leave(connectionId);
    }

    // Same name re-joining the same room (e.g. after a reconnect) replaces the stale entry.
    this.members.forEach((m, id) => {
      if (id !== connectionId && m.username === username && m.room === room) {
        this.members.delete(id);
      }
    });

    this.members.set(connectionId, { username, room });
    this.sendTo(connectionId, { type: 'message_history', data: this.historyOf(room) });
    this.postSystem(room, username, 'joined the chat');
    this.broadcastUsers(room);
    this.broadcastRooms();
  }

  private leave(connectionId: string): void {
    const member = this.members.get(connectionId);
    if (!member) {
      return;
    }
    this.members.delete(connectionId);
    if (this.rooms.has(member.room)) {
      this.postSystem(member.room, member.username, 'left the chat');
      this.broadcastUsers(member.room);
    }
    this.broadcastRooms();
    this.cleanupIfOrphaned(member.room);
  }

  private deleteRoom(connectionId: string, name: unknown): void {
    if (typeof name !== 'string' || !this.rooms.has(name)) {
      return;
    }
    const state = this.rooms.get(name)!;
    if (state.ownerId && state.ownerId !== connectionId) {
      this.sendTo(connectionId, { type: 'room_error', data: { message: 'Only the room creator can delete this room.' } });
      return;
    }
    this.members.forEach((m, id) => {
      if (m.room === name) {
        this.sendTo(id, { type: 'force_leave_room', data: {} });
        this.members.delete(id);
      }
    });
    this.rooms.delete(name);
    this.history.delete(name);
    this.broadcastRooms();
  }

  private postMessage(connectionId: string, rawText: unknown): void {
    const member = this.members.get(connectionId);
    const text = typeof rawText === 'string' ? rawText.trim() : '';
    if (!member || !text) {
      return;
    }
    const msg: Message = {
      id: `msg-${this.now()}-${this.randomId()}`,
      username: member.username,
      room: member.room,
      text,
      timestamp: this.now(),
    };
    this.append(member.room, msg);
    this.broadcastToRoom(member.room, { type: 'receive_message', data: msg });
  }

  private relayTyping(connectionId: string, type: 'typing_start' | 'typing_stop'): void {
    const member = this.members.get(connectionId);
    if (!member) {
      return;
    }
    this.members.forEach((m, id) => {
      if (id !== connectionId && m.room === member.room) {
        this.sendTo(id, { type, username: member.username });
      }
    });
  }

  // ─── Helpers ────────────────────────────────────────────────────────────────

  private postSystem(room: string, username: string, text: string): void {
    const msg: Message = {
      id: `sys-${this.now()}-${this.randomId()}`,
      username,
      room,
      text,
      timestamp: this.now(),
      isSystem: true,
    };
    this.append(room, msg);
    this.broadcastToRoom(room, { type: 'receive_message', data: msg });
  }

  private append(room: string, msg: Message): void {
    const list = this.history.get(room) ?? [];
    list.push(msg);
    if (list.length > this.maxHistory) {
      list.splice(0, list.length - this.maxHistory);
    }
    this.history.set(room, list);
  }

  private membersOf(room: string): Array<[string, Member]> {
    return [...this.members].filter(([, m]) => m.room === room);
  }

  private broadcastUsers(room: string): void {
    const users: User[] = this.membersOf(room).map(([, m]) => ({ username: m.username }));
    this.broadcastToRoom(room, { type: 'users_list', data: users });
  }

  private broadcastRooms(): void {
    const frame: ServerFrame = { type: 'rooms_list', data: this.roomsList() };
    this.connectedIds().forEach((id) => this.sendTo(id, frame));
  }

  private broadcastToRoom(room: string, frame: ServerFrame): void {
    this.membersOf(room).forEach(([id]) => this.sendTo(id, frame));
  }

  /** A room whose creator is gone becomes ownerless and is removed once nobody is in it. */
  private releaseOwnedRooms(connectionId: string): void {
    let changed = false;
    this.rooms.forEach((state, name) => {
      if (state.ownerId !== connectionId) {
        return;
      }
      state.ownerId = undefined;
      if (this.membersOf(name).length === 0) {
        this.rooms.delete(name);
        this.history.delete(name);
        changed = true;
      }
    });
    if (changed) {
      this.broadcastRooms();
    }
  }

  private cleanupIfOrphaned(room: string): void {
    const state = this.rooms.get(room);
    if (state && !state.ownerId && this.membersOf(room).length === 0) {
      this.rooms.delete(room);
      this.history.delete(room);
      this.broadcastRooms();
    }
  }

  private connectedIds(): string[] {
    return [...new Set([...this.connections, ...this.members.keys()])];
  }

  private sendTo(connectionId: string, frame: ServerFrame): void {
    this.send(connectionId, encode(frame));
  }
}
