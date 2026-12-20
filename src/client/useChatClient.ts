import { useEffect, useRef, useState } from 'react';
import { Animated } from 'react-native';
import { DEFAULT_ROOM, ClientFrame, Message, RoomInfo, SERVER_PORT, ServerFrame, User, decode, encode } from '../protocol';
import { HostHandle, getGatewayIp, startHost, stopAnyHost } from '../server/nativeHost';

export type Step = 'setup' | 'connecting' | 'lobby' | 'chat';

const CONNECT_TIMEOUT_MS = 2500;
const RETRY_DELAY_MS = 3000;
const TYPING_IDLE_MS = 1500;
const ERROR_VISIBLE_MS = 4000;

/**
 * All client-side state and actions: discovery, becoming host, lobby and chat.
 * Screens are pure views over what this hook returns.
 */
export function useChatClient() {
  const [step, setStep] = useState<Step>('setup');
  const [username, setUsername] = useState('');
  const [room, setRoom] = useState('');

  const [isHost, setIsHost] = useState(false);
  const [localIp, setLocalIp] = useState('');
  const [connStatus, setConnStatus] = useState('');

  const [availableRooms, setAvailableRooms] = useState<RoomInfo[]>([]);
  const [lobbyError, setLobbyError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showJoinModal, setShowJoinModal] = useState(false);
  const errorFade = useRef(new Animated.Value(0)).current;

  const [messages, setMessages] = useState<Message[]>([]);
  const [activeUsers, setActiveUsers] = useState<User[]>([]);
  const [typingUsers, setTypingUsers] = useState<string[]>([]);

  const ws = useRef<WebSocket | null>(null);
  const host = useRef<HostHandle | null>(null);
  const isTyping = useRef(false);
  const typingTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const errorTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingRoomPassword = useRef('');
  const intentionalDisconnect = useRef(false);
  /** Rooms created by this connection, so only their creator is offered the delete action. */
  const ownedRooms = useRef<Set<string>>(new Set());
  /** Room currently being joined; confirmed when `message_history` arrives. */
  const joiningRoom = useRef('');
  // Latest values for socket callbacks registered in earlier renders.
  const usernameRef = useRef(username);
  usernameRef.current = username;

  useEffect(() => {
    return () => {
      cleanupNetwork();
      if (errorTimeout.current) clearTimeout(errorTimeout.current);
      if (typingTimeout.current) clearTimeout(typingTimeout.current);
    };
  }, []);

  // ─── Helpers ────────────────────────────────────────────────────────────────

  const send = (frame: ClientFrame) => {
    if (ws.current && ws.current.readyState === WebSocket.OPEN) {
      ws.current.send(encode(frame));
    }
  };

  const resetRoomState = () => {
    setRoom('');
    setMessages([]);
    setActiveUsers([]);
    setTypingUsers([]);
  };

  const cleanupNetwork = () => {
    if (ws.current) {
      ws.current.close();
      ws.current = null;
    }
    if (host.current) {
      host.current.stop();
      host.current = null;
    } else {
      stopAnyHost();
    }
    setIsHost(false);
    ownedRooms.current.clear();
    setLocalIp('');
    setAvailableRooms([]);
    setLobbyError('');
  };

  const hideError = () => {
    Animated.timing(errorFade, { toValue: 0, duration: 300, useNativeDriver: true }).start(() => setLobbyError(''));
  };

  const showError = (msg: string) => {
    if (errorTimeout.current) clearTimeout(errorTimeout.current);
    if (!msg) {
      hideError();
      return;
    }
    setLobbyError(msg);
    Animated.timing(errorFade, { toValue: 1, duration: 300, useNativeDriver: true }).start();
    errorTimeout.current = setTimeout(hideError, ERROR_VISIBLE_MS);
  };

  // ─── Discovery & connect ────────────────────────────────────────────────────

  const attemptConnect = (url: string): Promise<boolean> =>
    new Promise((resolve) => {
      let settled = false;
      const socket = new WebSocket(url);
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          socket.close();
          resolve(false);
        }
      }, CONNECT_TIMEOUT_MS);
      socket.onopen = () => {
        if (!settled) {
          clearTimeout(timer);
          settled = true;
          ws.current = socket;
          resolve(true);
        }
      };
      socket.onerror = () => {
        if (!settled) {
          clearTimeout(timer);
          settled = true;
          resolve(false);
        }
      };
    });

  const startDiscoveryAndConnect = async () => {
    intentionalDisconnect.current = false;
    setStep('connecting');
    setConnStatus('Scanning network...');
    cleanupNetwork();
    try {
      const gateway = await getGatewayIp();
      if (gateway && gateway !== '0.0.0.0' && gateway !== '127.0.0.1') {
        setConnStatus(`Connecting to host at ${gateway}...`);
        if (await attemptConnect(`ws://${gateway}:${SERVER_PORT}`)) {
          enterLobby(ws.current!);
          return;
        }
      }
      setConnStatus('No host found. Becoming host...');
      host.current = await startHost(SERVER_PORT);
      setIsHost(true);
      setLocalIp(host.current.localIp);
      if (await attemptConnect(`ws://127.0.0.1:${SERVER_PORT}`)) {
        enterLobby(ws.current!);
        // The host goes straight into the default room, so newcomers see a room to tap instead of an empty lobby.
        pendingRoomPassword.current = '';
        send({ type: 'create_room', roomName: DEFAULT_ROOM });
      } else {
        throw new Error('Could not connect to local server.');
      }
    } catch (e: any) {
      setConnStatus(`Failed: ${e?.message ?? e}`);
      setTimeout(() => setStep('setup'), RETRY_DELAY_MS);
    }
  };

  const handleUnexpectedClose = (status: string) => () => {
    if (intentionalDisconnect.current) {
      intentionalDisconnect.current = false;
      return;
    }
    setConnStatus(status);
    setStep('connecting');
    setTimeout(() => startDiscoveryAndConnect(), RETRY_DELAY_MS);
  };

  // ─── Lobby ──────────────────────────────────────────────────────────────────

  const enterLobby = (socket: WebSocket) => {
    setStep('lobby');
    socket.onmessage = (event) => {
      const frame = decode<ServerFrame>(event.data);
      if (!frame) return;
      switch (frame.type) {
        case 'rooms_list':
          setAvailableRooms(frame.data);
          setRefreshing(false);
          break;
        case 'room_created':
          ownedRooms.current.add(frame.data.room);
          setShowCreateModal(false);
          setLobbyError('');
          joinRoom(frame.data.room, pendingRoomPassword.current || undefined);
          break;
        case 'room_error':
          setShowCreateModal(false);
          showError(frame.data.message);
          break;
        case 'join_error':
          setShowJoinModal(false);
          showError(frame.data.message);
          break;
        case 'message_history':
          setRoom(joiningRoom.current);
          setMessages(frame.data);
          setStep('chat');
          enterChat(socket);
          break;
      }
    };
    socket.onclose = handleUnexpectedClose('Disconnected. Retrying...');
    send({ type: 'get_rooms' });
  };

  const refreshRooms = () => {
    setRefreshing(true);
    send({ type: 'get_rooms' });
    setTimeout(() => setRefreshing(false), 2000);
  };

  const joinRoom = (roomName: string, password?: string) => {
    if (!ws.current) return;
    joiningRoom.current = roomName;
    send({ type: 'join', username: usernameRef.current, room: roomName, password: password || '' });
  };

  const createRoom = (name: string, password: string) => {
    setLobbyError('');
    const trimmed = name.trim();
    if (!trimmed) {
      showError('Room name required.');
      return;
    }
    pendingRoomPassword.current = password.trim();
    setShowCreateModal(false);
    send({ type: 'create_room', roomName: trimmed, password: pendingRoomPassword.current || undefined });
  };

  // ─── Chat ───────────────────────────────────────────────────────────────────

  const enterChat = (socket: WebSocket) => {
    socket.onmessage = (event) => {
      const frame = decode<ServerFrame>(event.data);
      if (!frame) return;
      switch (frame.type) {
        case 'receive_message':
          setMessages((prev) => [...prev, frame.data]);
          break;
        case 'users_list':
          setActiveUsers(frame.data);
          break;
        case 'typing_start':
          setTypingUsers((prev) => (prev.includes(frame.username) ? prev : [...prev, frame.username]));
          break;
        case 'typing_stop':
          setTypingUsers((prev) => prev.filter((u) => u !== frame.username));
          break;
        case 'force_leave_room':
          resetRoomState();
          enterLobby(socket);
          break;
      }
    };
    socket.onclose = handleUnexpectedClose('Disconnected.');
  };

  const stopTyping = () => {
    if (isTyping.current) {
      isTyping.current = false;
      send({ type: 'typing_stop' });
    }
  };

  const onInputActivity = () => {
    if (!isTyping.current) {
      isTyping.current = true;
      send({ type: 'typing_start' });
    }
    if (typingTimeout.current) clearTimeout(typingTimeout.current);
    typingTimeout.current = setTimeout(stopTyping, TYPING_IDLE_MS);
  };

  const sendMessage = (text: string): boolean => {
    const trimmed = text.trim();
    if (!trimmed || !ws.current) return false;
    send({ type: 'send_message', text: trimmed });
    stopTyping();
    return true;
  };

  const leaveRoom = () => {
    send({ type: 'leave_room' });
    resetRoomState();
    if (ws.current) enterLobby(ws.current);
  };

  const deleteRoom = (roomName: string) => send({ type: 'delete_room', roomName });

  const disconnect = () => {
    intentionalDisconnect.current = true;
    cleanupNetwork();
    resetRoomState();
    setStep('setup');
  };

  const start = () => {
    if (username.trim()) startDiscoveryAndConnect();
  };

  return {
    // state
    step,
    username,
    room,
    /** True when this connection created the room it is currently in. */
    roomOwnedByMe: ownedRooms.current.has(room),
    isHost,
    localIp,
    connStatus,
    availableRooms,
    lobbyError,
    errorFade,
    refreshing,
    showCreateModal,
    showJoinModal,
    messages,
    activeUsers,
    typingUsers,
    // setters for form/modals
    setUsername,
    setShowCreateModal,
    setShowJoinModal,
    // actions
    start,
    refreshRooms,
    joinRoom,
    createRoom,
    showError,
    sendMessage,
    onInputActivity,
    leaveRoom,
    deleteRoom,
    disconnect,
  };
}

export type ChatClient = ReturnType<typeof useChatClient>;
