import { ChatServer } from '../src/server/ChatServer';
import { ClientFrame, ServerFrame } from '../src/protocol';

/** Test harness: records every frame the server sends, per connection. */
function setup(maxHistory?: number) {
  const outbox = new Map<string, ServerFrame[]>();
  let clock = 1_000;
  const server = new ChatServer(
    (id, payload) => {
      if (!outbox.has(id)) outbox.set(id, []);
      outbox.get(id)!.push(JSON.parse(payload));
    },
    { now: () => clock++, randomId: () => 'r', maxHistory },
  );
  const connect = (id: string) => server.handleConnect(id);
  const send = (id: string, frame: ClientFrame) => server.handleFrame(id, frame);
  const frames = (id: string, type?: ServerFrame['type']) =>
    (outbox.get(id) ?? []).filter((f) => !type || f.type === type);
  const last = (id: string, type: ServerFrame['type']) => frames(id, type).slice(-1)[0] as any;
  const clear = () => outbox.clear();
  return { server, connect, send, frames, last, clear };
}

describe('ChatServer', () => {
  it('creates rooms and lists them to every connection, including lobby clients', () => {
    const t = setup();
    t.connect('a');
    t.connect('b');
    t.send('a', { type: 'create_room', roomName: '  general  ' });

    expect(t.last('a', 'room_created').data).toEqual({ room: 'general' });
    expect(t.last('b', 'rooms_list').data).toEqual([{ name: 'general', memberCount: 0, hasPassword: false }]);
  });

  it('rejects empty and duplicate room names', () => {
    const t = setup();
    t.connect('a');
    t.send('a', { type: 'create_room', roomName: '   ' });
    expect(t.last('a', 'room_error').data.message).toMatch(/empty/);

    t.send('a', { type: 'create_room', roomName: 'x' });
    t.send('a', { type: 'create_room', roomName: 'x' });
    expect(t.last('a', 'room_error').data.message).toMatch(/exists/);
  });

  it('enforces room passwords and reports protected rooms', () => {
    const t = setup();
    t.connect('a');
    t.send('a', { type: 'create_room', roomName: 'secret', password: 'pw' });
    expect(t.server.roomsList()).toEqual([{ name: 'secret', memberCount: 0, hasPassword: true }]);

    t.send('a', { type: 'join', username: 'alice', room: 'secret', password: 'nope' });
    expect(t.last('a', 'join_error').data.message).toBe('Wrong password.');

    t.send('a', { type: 'join', username: 'alice', room: 'secret', password: 'pw' });
    expect(t.frames('a', 'message_history')).toHaveLength(1);
  });

  it('rejects joining a missing room or with an empty username', () => {
    const t = setup();
    t.connect('a');
    t.send('a', { type: 'join', username: 'alice', room: 'nowhere' });
    expect(t.last('a', 'join_error').data.message).toBe('Room does not exist.');

    t.send('a', { type: 'create_room', roomName: 'r' });
    t.send('a', { type: 'join', username: '  ', room: 'r' });
    expect(t.last('a', 'join_error').data.message).toMatch(/Username/);
  });

  it('sends history on join and broadcasts messages to the room only', () => {
    const t = setup();
    ['a', 'b', 'c'].forEach(t.connect);
    t.send('a', { type: 'create_room', roomName: 'r1' });
    t.send('a', { type: 'create_room', roomName: 'r2' });
    t.send('a', { type: 'join', username: 'alice', room: 'r1' });
    t.send('a', { type: 'send_message', text: 'hello' });

    t.send('b', { type: 'join', username: 'bob', room: 'r1' });
    t.send('c', { type: 'join', username: 'carol', room: 'r2' });

    const history = t.last('b', 'message_history').data;
    expect(history.map((m: any) => m.text)).toEqual(['joined the chat', 'hello']);

    t.clear();
    t.send('b', { type: 'send_message', text: 'hi alice' });
    expect(t.last('a', 'receive_message').data).toMatchObject({ username: 'bob', room: 'r1', text: 'hi alice' });
    expect(t.frames('c', 'receive_message')).toHaveLength(0);
  });

  it('uses the server-side identity, ignoring spoofed username/room in frames', () => {
    const t = setup();
    ['a', 'b'].forEach(t.connect);
    t.send('a', { type: 'create_room', roomName: 'r1' });
    t.send('a', { type: 'create_room', roomName: 'r2' });
    t.send('a', { type: 'join', username: 'alice', room: 'r1' });
    t.send('b', { type: 'join', username: 'bob', room: 'r2' });
    t.clear();

    t.send('a', { type: 'send_message', username: 'bob', room: 'r2', text: 'spoof' });

    expect(t.frames('b', 'receive_message')).toHaveLength(0);
    expect(t.last('a', 'receive_message').data).toMatchObject({ username: 'alice', room: 'r1', text: 'spoof' });
  });

  it('ignores messages from connections that have not joined a room, and blank text', () => {
    const t = setup();
    t.connect('a');
    t.send('a', { type: 'create_room', roomName: 'r' });
    t.send('a', { type: 'send_message', text: 'nobody hears this' });
    expect(t.server.historyOf('r')).toHaveLength(0);

    t.send('a', { type: 'join', username: 'alice', room: 'r' });
    t.send('a', { type: 'send_message', text: '   ' });
    expect(t.server.historyOf('r').map((m) => m.text)).toEqual(['joined the chat']);
  });

  it('relays typing only to other members of the same room', () => {
    const t = setup();
    ['a', 'b', 'c'].forEach(t.connect);
    t.send('a', { type: 'create_room', roomName: 'r' });
    t.send('a', { type: 'create_room', roomName: 'other' });
    t.send('a', { type: 'join', username: 'alice', room: 'r' });
    t.send('b', { type: 'join', username: 'bob', room: 'r' });
    t.send('c', { type: 'join', username: 'carol', room: 'other' });
    t.clear();

    t.send('a', { type: 'typing_start' });
    expect(t.frames('b', 'typing_start')).toEqual([{ type: 'typing_start', username: 'alice' }]);
    expect(t.frames('a', 'typing_start')).toHaveLength(0);
    expect(t.frames('c', 'typing_start')).toHaveLength(0);
  });

  it('announces leaves, records them in history, and updates the user list', () => {
    const t = setup();
    ['a', 'b'].forEach(t.connect);
    t.send('a', { type: 'create_room', roomName: 'r' });
    t.send('a', { type: 'join', username: 'alice', room: 'r' });
    t.send('b', { type: 'join', username: 'bob', room: 'r' });

    t.server.handleDisconnect('b');

    expect(t.last('a', 'users_list').data).toEqual([{ username: 'alice' }]);
    expect(t.server.historyOf('r').slice(-1)[0]).toMatchObject({ username: 'bob', text: 'left the chat', isSystem: true });
    expect(t.server.roomsList()[0].memberCount).toBe(1);
  });

  it('moves a connection out of its old room when it joins another', () => {
    const t = setup();
    t.connect('a');
    t.send('a', { type: 'create_room', roomName: 'r1' });
    t.send('a', { type: 'create_room', roomName: 'r2' });
    t.send('a', { type: 'join', username: 'alice', room: 'r1' });
    t.send('a', { type: 'join', username: 'alice', room: 'r2' });

    const counts = Object.fromEntries(t.server.roomsList().map((r) => [r.name, r.memberCount]));
    expect(counts).toEqual({ r1: 0, r2: 1 });
  });

  it('deleting a room kicks its members and clears its history', () => {
    const t = setup();
    ['a', 'b'].forEach(t.connect);
    t.send('a', { type: 'create_room', roomName: 'r' });
    t.send('b', { type: 'join', username: 'bob', room: 'r' });

    t.send('a', { type: 'delete_room', roomName: 'r' });

    expect(t.frames('b', 'force_leave_room')).toHaveLength(1);
    expect(t.server.roomsList()).toEqual([]);
    expect(t.server.historyOf('r')).toEqual([]);
  });

  it('caps stored history per room', () => {
    const t = setup(3);
    t.connect('a');
    t.send('a', { type: 'create_room', roomName: 'r' });
    t.send('a', { type: 'join', username: 'alice', room: 'r' });
    ['1', '2', '3', '4'].forEach((text) => t.send('a', { type: 'send_message', text }));

    expect(t.server.historyOf('r').map((m) => m.text)).toEqual(['2', '3', '4']);
  });

  it('only lets the room creator delete it', () => {
    const t = setup();
    ['a', 'b'].forEach(t.connect);
    t.send('a', { type: 'create_room', roomName: 'r' });

    t.send('b', { type: 'delete_room', roomName: 'r' });
    expect(t.last('b', 'room_error').data.message).toMatch(/creator/);
    expect(t.server.roomsList().map((r) => r.name)).toEqual(['r']);

    t.send('a', { type: 'delete_room', roomName: 'r' });
    expect(t.server.roomsList()).toEqual([]);
  });

  it('releases rooms when their creator disconnects and drops them once empty', () => {
    const t = setup();
    ['a', 'b'].forEach(t.connect);
    t.send('a', { type: 'create_room', roomName: 'shared' });
    t.send('a', { type: 'create_room', roomName: 'empty' });
    t.send('a', { type: 'join', username: 'alice', room: 'shared' });
    t.send('b', { type: 'join', username: 'bob', room: 'shared' });

    t.server.handleDisconnect('a');

    // 'empty' had no one in it and its creator is gone; 'shared' still has bob.
    expect(t.server.roomsList().map((r) => r.name)).toEqual(['shared']);
    t.send('b', { type: 'leave_room' });
    expect(t.server.roomsList()).toEqual([]);
  });

  it('ignores malformed raw frames', () => {
    const t = setup();
    t.connect('a');
    expect(() => {
      t.server.handleRaw('a', 'not json');
      t.server.handleRaw('a', '[]');
      t.server.handleRaw('a', JSON.stringify({ type: 'unknown_type' }));
    }).not.toThrow();
    expect(t.frames('a')).toHaveLength(0);
  });
});
