import React, { useState, useEffect, useRef } from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  NativeModules,
  DeviceEventEmitter,
  StatusBar,
  ScrollView,
  Modal,
  Linking,
  Animated,
  RefreshControl,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';

const { WebSocketServerModule } = NativeModules;

// ─── Interfaces ────────────────────────────────────────────────────────────────

interface Message {
  id: string;
  username: string;
  room: string;
  text: string;
  timestamp: number;
  isSystem?: boolean;
}

interface User {
  username: string;
  connectionId?: string;
}

interface RoomInfo {
  name: string;
  memberCount: number;
  hasPassword: boolean;
}

// ─── Constants ─────────────────────────────────────────────────────────────────

const SOCIAL = [
  { icon: 'github', url: 'https://github.com/DivyaJaviya01', color: '#ffffff', bg: '#24292e' },
  { icon: 'instagram', url: 'https://www.instagram.com/_divya_javiya_?igsh=bmhtdHZvdjNkejFn', color: '#ffffff', bg: '#E1306C' },
  { icon: 'linkedin', url: 'https://www.linkedin.com/in/divya-javiya-b22b6b3a6?utm_source=share_via&utm_content=profile&utm_medium=member_android', color: '#ffffff', bg: '#0A66C2' },
];

// ─── App ────────────────────────────────────────────────────────────────────────

export default function App() {
  // ── Setup state
  const [step, setStep] = useState<'setup' | 'connecting' | 'lobby' | 'chat'>('setup');
  const [username, setUsername] = useState('');
  const [room, setRoom] = useState('');
  const [showInfoModal, setShowInfoModal] = useState(false);

  // ── Networking state
  const [isHost, setIsHost] = useState(false);
  const [localIp, setLocalIp] = useState('');
  const [connStatus, setConnStatus] = useState('');

  // ── Lobby state
  const [availableRooms, setAvailableRooms] = useState<RoomInfo[]>([]);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createRoomName, setCreateRoomName] = useState('');
  const [createRoomPassword, setCreateRoomPassword] = useState('');
  const [showJoinModal, setShowJoinModal] = useState(false);
  const [selectedRoom, setSelectedRoom] = useState<RoomInfo | null>(null);
  const [joinPassword, setJoinPassword] = useState('');
  const [lobbyError, setLobbyError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const errorTimeoutRef = useRef<any>(null);
  const fadeAnim = useRef(new Animated.Value(0)).current;

  const onRefresh = () => {
    setRefreshing(true);
    if (ws.current && ws.current.readyState === WebSocket.OPEN) {
      ws.current.send(JSON.stringify({ type: 'get_rooms' }));
    }
    setTimeout(() => {
      setRefreshing(false);
    }, 2000);
  };

  const dismissError = () => {
    Animated.timing(fadeAnim, {
      toValue: 0,
      duration: 300,
      useNativeDriver: true,
    }).start(() => {
      setLobbyError('');
    });
  };

  const showError = (msg: string) => {
    if (errorTimeoutRef.current) clearTimeout(errorTimeoutRef.current);
    if (msg) {
      setLobbyError(msg);
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 300,
        useNativeDriver: true,
      }).start();
      errorTimeoutRef.current = setTimeout(() => {
        dismissError();
      }, 4000);
    } else {
      dismissError();
    }
  };

  // ── Chat state
  const [messages, setMessages] = useState<Message[]>([]);
  const [activeUsers, setActiveUsers] = useState<User[]>([]);
  const [inputText, setInputText] = useState('');
  const [typingUsers, setTypingUsers] = useState<string[]>([]);

  // ── Server-side refs
  const serverConnections = useRef<Map<string, { username: string; room: string }>>(new Map());
  const serverMessages = useRef<Map<string, Message[]>>(new Map());
  const serverRooms = useRef<Map<string, { password?: string }>>(new Map());
  const serverSubscriptions = useRef<any[]>([]);

  // ── Client-side refs
  const ws = useRef<WebSocket | null>(null);
  const isTyping = useRef(false);
  const typingTimeoutRef = useRef<any>(null);
  const flatListRef = useRef<FlatList | null>(null);
  const pendingRoomPassword = useRef<string>('');
  const intentionalDisconnect = useRef(false);

  useEffect(() => {
    return () => {
      cleanupNetwork();
      if (errorTimeoutRef.current) clearTimeout(errorTimeoutRef.current);
    };
  }, []);

  // ─── Cleanup ─────────────────────────────────────────────────────────────────

  const cleanupNetwork = () => {
    if (ws.current) { ws.current.close(); ws.current = null; }
    serverSubscriptions.current.forEach((sub) => sub.remove());
    serverSubscriptions.current = [];
    WebSocketServerModule.stopServer().catch(() => {});
    setIsHost(false);
    setLocalIp('');
    setAvailableRooms([]);
    setLobbyError('');
  };

  // ─── Server helpers ───────────────────────────────────────────────────────────

  const broadcastToAll = (type: string, data: any) => {
    const payload = JSON.stringify({ type, data });
    serverConnections.current.forEach((_, connId) => {
      WebSocketServerModule.sendToClient(connId, payload).catch(() => {});
    });
  };

  const broadcastToRoom = (roomName: string, type: string, data: any) => {
    const payload = JSON.stringify({ type, data });
    serverConnections.current.forEach((user, connId) => {
      if (user.room === roomName) {
        WebSocketServerModule.sendToClient(connId, payload).catch(() => {});
      }
    });
  };

  const sendToClient = (connId: string, type: string, data: any) => {
    WebSocketServerModule.sendToClient(connId, JSON.stringify({ type, data })).catch(() => {});
  };

  const getRoomsList = (): RoomInfo[] => {
    const list: RoomInfo[] = [];
    serverRooms.current.forEach((roomData, roomName) => {
      let count = 0;
      serverConnections.current.forEach((conn) => {
        if (conn.room === roomName) count++;
      });
      list.push({ name: roomName, memberCount: count, hasPassword: !!roomData.password });
    });
    return list;
  };

  const sendUpdatedRoomsToAll = () => { broadcastToAll('rooms_list', getRoomsList()); };

  const sendUpdatedUserList = (roomName: string) => {
    const list: User[] = [];
    serverConnections.current.forEach((user) => {
      if (user.room === roomName) list.push({ username: user.username });
    });
    broadcastToRoom(roomName, 'users_list', list);
  };

  // ─── Server message handler ────────────────────────────────────────────────────

  const handleServerMessage = (connId: string, payload: any) => {
    const { type, username: senderName, room: targetRoom, password, text } = payload;

    if (type === 'get_rooms') {
      sendToClient(connId, 'rooms_list', getRoomsList());
      return;
    }

    if (type === 'create_room') {
      const roomName: string = (payload.roomName || '').trim();
      const roomPassword: string | undefined = payload.password || undefined;
      if (!roomName) { sendToClient(connId, 'room_error', { message: 'Room name cannot be empty.' }); return; }
      if (serverRooms.current.has(roomName)) { sendToClient(connId, 'room_error', { message: 'Room already exists.' }); return; }
      serverRooms.current.set(roomName, { password: roomPassword || undefined });
      sendToClient(connId, 'room_created', { room: roomName });
      sendUpdatedRoomsToAll();
      return;
    }

    if (type === 'join') {
      if (!serverRooms.current.has(targetRoom)) { sendToClient(connId, 'join_error', { message: 'Room does not exist.' }); return; }
      const roomData = serverRooms.current.get(targetRoom)!;
      if (roomData.password && roomData.password !== password) { sendToClient(connId, 'join_error', { message: 'Wrong password.' }); return; }
      
      // Prevent duplicate active users in the room
      serverConnections.current.forEach((user, id) => {
        if (user.username === senderName && user.room === targetRoom) {
          serverConnections.current.delete(id);
        }
      });

      serverConnections.current.set(connId, { username: senderName, room: targetRoom });
      const history = serverMessages.current.get(targetRoom) || [];
      sendToClient(connId, 'message_history', history);
      const joinMsg: Message = { id: `sys-${Date.now()}`, username: senderName, room: targetRoom, text: 'joined the chat', timestamp: Date.now(), isSystem: true };
      if (!serverMessages.current.has(targetRoom)) serverMessages.current.set(targetRoom, []);
      serverMessages.current.get(targetRoom)!.push(joinMsg);
      broadcastToRoom(targetRoom, 'receive_message', joinMsg);
      sendUpdatedUserList(targetRoom);
      sendUpdatedRoomsToAll();
      return;
    }

    if (type === 'leave_room') {
      const user = serverConnections.current.get(connId);
      if (user) {
        const userRoom = user.room;
        serverConnections.current.delete(connId);
        const leaveMsg: Message = { id: `sys-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`, username: user.username, room: userRoom, text: 'left the chat', timestamp: Date.now(), isSystem: true };
        if (!serverMessages.current.has(userRoom)) serverMessages.current.set(userRoom, []);
        serverMessages.current.get(userRoom)!.push(leaveMsg);
        broadcastToRoom(userRoom, 'receive_message', leaveMsg);
        sendUpdatedUserList(userRoom);
        sendUpdatedRoomsToAll();
      }
      return;
    }

    if (type === 'delete_room') {
      const roomName = payload.roomName;
      if (serverRooms.current.has(roomName)) {
        // Send force_leave_room to all clients in the room
        serverConnections.current.forEach((user, id) => {
          if (user.room === roomName) {
            sendToClient(id, 'force_leave_room', {});
            serverConnections.current.delete(id);
          }
        });
        serverRooms.current.delete(roomName);
        serverMessages.current.delete(roomName);
        sendUpdatedRoomsToAll();
      }
      return;
    }

    if (type === 'send_message') {
      const msg: Message = { id: `msg-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`, username: senderName, room: targetRoom, text, timestamp: Date.now() };
      if (!serverMessages.current.has(targetRoom)) serverMessages.current.set(targetRoom, []);
      serverMessages.current.get(targetRoom)!.push(msg);
      broadcastToRoom(targetRoom, 'receive_message', msg);
      return;
    }

    if (type === 'typing_start' || type === 'typing_stop') {
      serverConnections.current.forEach((user, id) => {
        if (user.room === targetRoom && id !== connId) {
          WebSocketServerModule.sendToClient(id, JSON.stringify({ type, username: senderName })).catch(() => {});
        }
      });
    }
  };

  // ─── Start server ───────────────────────────────────────────────────────────

  const startLocalServer = async () => {
    setConnStatus('Starting local server...');
    await WebSocketServerModule.startServer(3000);
    setIsHost(true);
    const ip = await WebSocketServerModule.getLocalIPAddress();
    setLocalIp(ip);
    serverSubscriptions.current.forEach((sub) => sub.remove());
    serverSubscriptions.current = [];
    const s1 = DeviceEventEmitter.addListener('onConnectionOpen', (data) => { console.log('Server: open', data.connectionId); });
    const s2 = DeviceEventEmitter.addListener('onConnectionClose', (data) => {
      const connId = data.connectionId;
      const user = serverConnections.current.get(connId);
      if (user) {
        const userRoom = user.room;
        serverConnections.current.delete(connId);
        const leaveMsg: Message = { id: `sys-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`, username: user.username, room: userRoom, text: 'left the chat', timestamp: Date.now(), isSystem: true };
        broadcastToRoom(userRoom, 'receive_message', leaveMsg);
        sendUpdatedUserList(userRoom);
        sendUpdatedRoomsToAll();
      }
    });
    const s3 = DeviceEventEmitter.addListener('onMessageReceived', (data) => {
      try { const payload = JSON.parse(data.message); handleServerMessage(data.connectionId, payload); }
      catch (e) { console.error('Server: bad JSON', e); }
    });
    const s4 = DeviceEventEmitter.addListener('onError', (data) => { console.error('Server error:', data.error); });
    serverSubscriptions.current = [s1, s2, s3, s4];
  };

  // ─── Discovery & connect ────────────────────────────────────────────────────

  const attemptConnect = (url: string): Promise<boolean> => {
    return new Promise((resolve) => {
      let resolved = false;
      const socket = new WebSocket(url);
      const timeout = setTimeout(() => { if (!resolved) { resolved = true; socket.close(); resolve(false); } }, 2500);
      socket.onopen = () => { if (!resolved) { clearTimeout(timeout); resolved = true; ws.current = socket; resolve(true); } };
      socket.onerror = () => { if (!resolved) { clearTimeout(timeout); resolved = true; resolve(false); } };
    });
  };

  const startDiscoveryAndConnect = async () => {
    setStep('connecting');
    setConnStatus('Scanning network...');
    cleanupNetwork();
    try {
      const gateway = await WebSocketServerModule.getGatewayIPAddress();
      console.log('Gateway:', gateway);
      if (gateway && gateway !== '0.0.0.0' && gateway !== '127.0.0.1') {
        setConnStatus(`Connecting to host at ${gateway}...`);
        const connected = await attemptConnect(`ws://${gateway}:3000`);
        if (connected) { setupLobbyListeners(ws.current!); setStep('lobby'); return; }
      }
      setConnStatus('No host found. Becoming host...');
      await startLocalServer();
      const connectedLocally = await attemptConnect('ws://127.0.0.1:3000');
      if (connectedLocally) { setupLobbyListeners(ws.current!); setStep('lobby'); }
      else throw new Error('Could not connect to local server.');
    } catch (e: any) {
      console.error('Discovery error:', e);
      setConnStatus(`Failed: ${e.message}`);
      setTimeout(() => setStep('setup'), 3000);
    }
  };

  // ─── Lobby socket listeners ──────────────────────────────────────────────────

  const setupLobbyListeners = (socket: WebSocket) => {
    socket.send(JSON.stringify({ type: 'get_rooms' }));
    socket.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data);
        const { type, data } = payload;
        if (type === 'rooms_list') {
          setAvailableRooms(data);
          setRefreshing(false);
        } else if (type === 'room_created') {
          setShowCreateModal(false);
          setLobbyError('');
          doJoinRoom(data.room, pendingRoomPassword.current || undefined);
        } else if (type === 'room_error') {
          setShowCreateModal(false);
          showError(data.message);
        } else if (type === 'join_error') {
          setShowJoinModal(false);
          showError(data.message);
        } else if (type === 'message_history') {
          setMessages(data);
          setStep('chat');
          setupChatListeners(socket);
        }
      } catch (e) { console.error('Lobby: bad JSON', e); }
    };
    socket.onclose = () => {
      if (intentionalDisconnect.current) {
        intentionalDisconnect.current = false;
        return;
      }
      setStep('connecting');
      setConnStatus('Disconnected. Retrying...');
      setTimeout(() => startDiscoveryAndConnect(), 3000);
    };
  };

  // ─── Chat socket listeners ───────────────────────────────────────────────────

  const setupChatListeners = (socket: WebSocket) => {
    socket.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data);
        const { type, data, username: senderName } = payload;
        if (type === 'receive_message') { setMessages((prev) => [...prev, data]); }
        else if (type === 'users_list') { setActiveUsers(data); }
        else if (type === 'typing_start') { setTypingUsers((prev) => prev.includes(senderName) ? prev : [...prev, senderName]); }
        else if (type === 'typing_stop') { setTypingUsers((prev) => prev.filter((u) => u !== senderName)); }
        else if (type === 'force_leave_room') {
          setRoom('');
          setMessages([]);
          setActiveUsers([]);
          setTypingUsers([]);
          setStep('lobby');
          // Reload rooms list and register lobby listeners
          socket.send(JSON.stringify({ type: 'get_rooms' }));
          setupLobbyListeners(socket);
        }
      } catch (e) { console.error('Chat: bad JSON', e); }
    };
    socket.onclose = () => {
      if (intentionalDisconnect.current) {
        intentionalDisconnect.current = false;
        return;
      }
      setConnStatus('Disconnected.');
      setStep('connecting');
      setTimeout(() => startDiscoveryAndConnect(), 3000);
    };
  };

  // ─── Lobby actions ────────────────────────────────────────────────────────────

  const doJoinRoom = (roomName: string, password?: string) => {
    if (!ws.current) return;
    setRoom(roomName);
    ws.current.send(JSON.stringify({ type: 'join', username, room: roomName, password: password || '' }));
  };

  const handleTapRoom = (roomInfo: RoomInfo) => {
    setLobbyError('');
    if (roomInfo.hasPassword) { setSelectedRoom(roomInfo); setJoinPassword(''); setShowJoinModal(true); }
    else doJoinRoom(roomInfo.name);
  };

  const handleConfirmJoin = () => { if (!selectedRoom) return; setShowJoinModal(false); doJoinRoom(selectedRoom.name, joinPassword); };

  const handleCreateRoom = () => {
    setLobbyError('');
    const name = createRoomName.trim();
    if (!name) { showError('Room name required.'); return; }
    pendingRoomPassword.current = createRoomPassword.trim();
    setShowCreateModal(false);
    ws.current?.send(JSON.stringify({ type: 'create_room', roomName: name, password: pendingRoomPassword.current || undefined }));
  };

  // ─── Chat actions ─────────────────────────────────────────────────────────────

  const handleSendMessage = () => {
    const text = inputText.trim();
    if (text && ws.current) { ws.current.send(JSON.stringify({ type: 'send_message', username, room, text })); setInputText(''); handleStopTyping(); }
  };

  const handleInputChange = (text: string) => {
    setInputText(text);
    if (!isTyping.current && ws.current) { isTyping.current = true; ws.current.send(JSON.stringify({ type: 'typing_start', username, room })); }
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => handleStopTyping(), 1500);
  };

  const handleStopTyping = () => {
    if (isTyping.current && ws.current) { isTyping.current = false; ws.current.send(JSON.stringify({ type: 'typing_stop', username, room })); }
  };

  const handleLeaveRoom = () => {
    if (ws.current) {
      ws.current.send(JSON.stringify({ type: 'leave_room' }));
    }
    setRoom('');
    setMessages([]);
    setActiveUsers([]);
    setTypingUsers([]);
    setStep('lobby');
    if (ws.current) {
      ws.current.send(JSON.stringify({ type: 'get_rooms' }));
      setupLobbyListeners(ws.current);
    }
  };

  const handleStopRoom = (roomName: string) => {
    if (ws.current) {
      ws.current.send(JSON.stringify({ type: 'delete_room', roomName }));
    }
  };

  const handleLeaveChat = () => {
    intentionalDisconnect.current = true;
    cleanupNetwork();
    setMessages([]);
    setActiveUsers([]);
    setTypingUsers([]);
    setRoom('');
    setStep('setup');
  };

  const handleStart = () => { if (username.trim()) startDiscoveryAndConnect(); };

  // ─── RENDER ───────────────────────────────────────────────────────────────────

  const renderContent = () => {

    // ── Setup
    if (step === 'setup') {
      return (
        <SafeAreaView style={styles.bg}>
          <StatusBar barStyle="light-content" backgroundColor="#0f0f11" />
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.flex} keyboardVerticalOffset={0}>
            
            <View style={styles.setupContainer}>

              {/* App name hero */}
              <View style={styles.heroSection}>
                <Text style={styles.appTagLine}>OFFLINE · LOCAL · INSTANT</Text>
                <View style={styles.appNameRow}>
                  <Text style={styles.appName}>Hotspot</Text>
                  <Text style={styles.appNameAccent}>Chat</Text>
                </View>
                <View style={styles.heroDivider} />
              </View>

              {/* Input card */}
              <View style={styles.card}>
                <View style={styles.inputRow}>
                  <MaterialCommunityIcons name="account-circle-outline" size={20} color="#4f46e5" style={styles.inputIcon} />
                  <TextInput
                    style={styles.cardInput}
                    placeholder="Enter your username"
                    placeholderTextColor="#4a4a5e"
                    value={username}
                    onChangeText={setUsername}
                    autoCapitalize="none"
                  />
                </View>
                <TouchableOpacity
                  style={[styles.primaryBtn, !username.trim() && styles.primaryBtnDisabled]}
                  onPress={handleStart}
                  disabled={!username.trim()}
                >
                  <MaterialCommunityIcons name="wifi" size={18} color="#fff" style={{ marginRight: 8 }} />
                  <Text style={styles.primaryBtnText}>Scan Network</Text>
                </TouchableOpacity>
              </View>

              {/* Footer dev socials */}
              <View style={styles.footerRow}>
                <Text style={styles.devLabel}>Made by Divya</Text>
                <View style={styles.socialRow}>
                  {SOCIAL.map((s) => {
                    if (s.icon === 'linkedin') {
                      return (
                        <View key={s.icon} style={{ position: 'relative' }}>
                          <TouchableOpacity
                            style={styles.infoSocialBtn}
                            onPress={() => setShowInfoModal(true)}
                            activeOpacity={0.7}
                          >
                            <MaterialCommunityIcons name="information-variant" size={18} color="#94a3b8" />
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={styles.socialBtn}
                            onPress={() => Linking.openURL(s.url)}
                          >
                            <MaterialCommunityIcons name={s.icon} size={18} color="#94a3b8" />
                          </TouchableOpacity>
                        </View>
                      );
                    }
                    return (
                      <TouchableOpacity
                        key={s.icon}
                        style={styles.socialBtn}
                        onPress={() => Linking.openURL(s.url)}
                      >
                        <MaterialCommunityIcons name={s.icon} size={18} color="#94a3b8" />
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            </View>
 
            {/* Info Modal */}
            <Modal transparent animationType="fade" visible={showInfoModal} onRequestClose={() => setShowInfoModal(false)}>
              <View style={styles.modalOverlay}>
                <View style={styles.modalSheet}>
                  <View style={styles.modalHandle} />
                  <MaterialCommunityIcons name="wifi-strength-4" size={32} color="#4f46e5" style={{ alignSelf: 'center', marginBottom: 12 }} />
                  <Text style={styles.modalTitle}>About HotspotChat</Text>
                  <Text style={styles.modalSubtitle}>Offline Local Communication</Text>
 
                  <ScrollView style={styles.infoScroll} showsVerticalScrollIndicator={false}>
                    <Text style={styles.infoSectionTitle}>What is this app?</Text>
                    <Text style={styles.infoText}>
                      HotspotChat lets you chat offline with nearby devices without any internet connection. It creates a local server on one device, and other devices connect to it automatically.
                    </Text>
 
                    <Text style={styles.infoSectionTitle}>How to use:</Text>
                    
                    <View style={styles.stepRow}>
                      <View style={styles.stepNumber}><Text style={styles.stepNumberText}>1</Text></View>
                      <Text style={styles.stepText}>Connect all devices to the same Wi-Fi network, OR enable Mobile Hotspot on one device and connect other devices to it.</Text>
                    </View>
 
                    <View style={styles.stepRow}>
                      <View style={styles.stepNumber}><Text style={styles.stepNumberText}>2</Text></View>
                      <Text style={styles.stepText}>Enter a username on each device and tap "Scan Network".</Text>
                    </View>
 
                    <View style={styles.stepRow}>
                      <View style={styles.stepNumber}><Text style={styles.stepNumberText}>3</Text></View>
                      <Text style={styles.stepText}>The app automatically finds the host or starts a local server if you are the first one.</Text>
                    </View>
 
                    <View style={styles.stepRow}>
                      <View style={styles.stepNumber}><Text style={styles.stepNumberText}>4</Text></View>
                      <Text style={styles.stepText}>Create or join rooms in the Lobby, and start chatting instantly!</Text>
                    </View>
                  </ScrollView>
 
                  <TouchableOpacity style={[styles.confirmBtn, { flex: 0, width: '100%', marginTop: 16 }]} onPress={() => setShowInfoModal(false)}>
                    <Text style={styles.confirmBtnText}>Got it!</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </Modal>

          </KeyboardAvoidingView>
        </SafeAreaView>
      );
    }

    // ── Connecting
    if (step === 'connecting') {
      return (
        <SafeAreaView style={styles.bg}>
          <StatusBar barStyle="light-content" backgroundColor="#0f0f11" />
          <View style={styles.centerFill}>
            <MaterialCommunityIcons name="wifi-strength-2" size={56} color="#4f46e5" />
            <ActivityIndicator size="large" color="#4f46e5" style={{ marginTop: 24 }} />
            <Text style={styles.connectingText}>{connStatus}</Text>
          </View>
        </SafeAreaView>
      );
    }

    // ── Lobby
    if (step === 'lobby') {
      return (
        <SafeAreaView style={styles.bg}>
          <StatusBar barStyle="light-content" backgroundColor="#0f0f11" />

          <View style={styles.topBar}>
            <View style={styles.topBarLeft}>
              <MaterialCommunityIcons name="home-variant-outline" size={22} color="#4f46e5" />
              <Text style={styles.topBarTitle}>Lobby</Text>
            </View>
            <View style={styles.topBarMiddle}>
              {isHost && (
                <View style={styles.hostBadge}>
                  <MaterialCommunityIcons name="server-network" size={12} color="#00e5a0" style={{ marginRight: 6 }} />
                  <Text style={styles.hostBadgeText}>{localIp}</Text>
                </View>
              )}
            </View>
            <View style={styles.topBarRight}>
              <TouchableOpacity style={styles.exitBtn} onPress={handleLeaveChat}>
                <MaterialCommunityIcons name="logout-variant" size={18} color="#ef4444" />
              </TouchableOpacity>
            </View>
          </View>

          <FlatList
            data={availableRooms}
            keyExtractor={(item) => item.name}
            style={styles.flex}
            contentContainerStyle={styles.lobbyList}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={onRefresh}
                colors={['#4f46e5']}
                tintColor="#4f46e5"
              />
            }
            ListHeaderComponent={
              <Text style={styles.sectionHeader}>
                <MaterialCommunityIcons name="door-open" size={14} color="#4f46e5" /> Available Rooms
              </Text>
            }
            ListEmptyComponent={
              <View style={styles.emptyBox}>
                <MaterialCommunityIcons name="door-closed-lock" size={48} color="#22222c" />
                <Text style={styles.emptyText}>No rooms yet</Text>
                <Text style={styles.emptySubText}>Create one below to get started</Text>
              </View>
            }
            renderItem={({ item }) => (
              <TouchableOpacity style={styles.roomCard} onPress={() => handleTapRoom(item)} activeOpacity={0.7}>
                <View style={styles.roomIcon}>
                  <MaterialCommunityIcons name={item.hasPassword ? 'lock' : 'forum-outline'} size={22} color="#4f46e5" />
                </View>
                <View style={styles.roomInfo}>
                  <Text style={styles.roomName}>{item.name}</Text>
                  <View style={styles.roomMeta}>
                    <MaterialCommunityIcons name="account-multiple" size={12} color="#94a3b8" />
                    <Text style={styles.roomMetaText}> {item.memberCount} online</Text>
                    {item.hasPassword && (
                      <Text style={styles.roomMetaProtected}>  · Protected</Text>
                    )}
                  </View>
                </View>
                <MaterialCommunityIcons name="chevron-right" size={22} color="#4f46e5" />
              </TouchableOpacity>
            )}
          />

          {!!lobbyError && (
            <Animated.View style={[styles.errorBar, { opacity: fadeAnim }]}>
              <MaterialCommunityIcons name="alert-circle-outline" size={18} color="#fff" />
              <Text style={styles.errorBarText}>{lobbyError}</Text>
              <TouchableOpacity onPress={() => showError('')} style={styles.errorCloseBtn}>
                <MaterialCommunityIcons name="close" size={18} color="#fff" />
              </TouchableOpacity>
            </Animated.View>
          )}

          <TouchableOpacity style={styles.fab} onPress={() => { setCreateRoomName(''); setCreateRoomPassword(''); setLobbyError(''); setShowCreateModal(true); }}>
            <MaterialCommunityIcons name="plus" size={22} color="#fff" />
            <Text style={styles.fabText}>Create Room</Text>
          </TouchableOpacity>

          {/* Create Room Modal */}
          <Modal transparent animationType="slide" visible={showCreateModal} onRequestClose={() => setShowCreateModal(false)}>
            <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.modalOverlay}>
              <View style={styles.modalSheet}>
                <View style={styles.modalHandle} />
                <Text style={styles.modalTitle}>Create Room</Text>

                <View style={styles.inputRow}>
                  <MaterialCommunityIcons name="forum-outline" size={20} color="#4f46e5" style={styles.inputIcon} />
                  <TextInput style={styles.cardInput} placeholder="Room name" placeholderTextColor="#4a4a5e" value={createRoomName} onChangeText={setCreateRoomName} autoCapitalize="none" />
                </View>

                <View style={styles.inputRow}>
                  <MaterialCommunityIcons name="lock-outline" size={20} color="#4f46e5" style={styles.inputIcon} />
                  <TextInput style={styles.cardInput} placeholder="Password (optional)" placeholderTextColor="#4a4a5e" value={createRoomPassword} onChangeText={setCreateRoomPassword} secureTextEntry />
                </View>

                <View style={styles.modalBtnRow}>
                  <TouchableOpacity style={styles.cancelBtn} onPress={() => setShowCreateModal(false)}>
                    <Text style={styles.cancelBtnText}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.confirmBtn} onPress={handleCreateRoom}>
                    <Text style={styles.confirmBtnText}>Create</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </KeyboardAvoidingView>
          </Modal>

          {/* Join Password Modal */}
          <Modal transparent animationType="fade" visible={showJoinModal} onRequestClose={() => setShowJoinModal(false)}>
            <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.modalOverlay}>
              <View style={styles.modalSheet}>
                <View style={styles.modalHandle} />
                <MaterialCommunityIcons name="lock" size={32} color="#4f46e5" style={{ alignSelf: 'center', marginBottom: 8 }} />
                <Text style={styles.modalTitle}>{selectedRoom?.name}</Text>
                <Text style={styles.modalSubtitle}>This room requires a password</Text>

                <View style={styles.inputRow}>
                  <MaterialCommunityIcons name="key-outline" size={20} color="#4f46e5" style={styles.inputIcon} />
                  <TextInput style={styles.cardInput} placeholder="Enter password" placeholderTextColor="#4a4a5e" value={joinPassword} onChangeText={setJoinPassword} secureTextEntry autoFocus />
                </View>

                <View style={styles.modalBtnRow}>
                  <TouchableOpacity style={styles.cancelBtn} onPress={() => setShowJoinModal(false)}>
                    <Text style={styles.cancelBtnText}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.confirmBtn} onPress={handleConfirmJoin}>
                    <Text style={styles.confirmBtnText}>Join</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </KeyboardAvoidingView>
          </Modal>
        </SafeAreaView>
      );
    }

    // ── Chat
    return (
      <SafeAreaView style={styles.bg}>
        <StatusBar barStyle="light-content" backgroundColor="#0f0f11" />
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.flex} keyboardVerticalOffset={0}>

          {/* Top bar */}
          <View style={styles.topBar}>
            <View style={styles.topBarLeft}>
              <MaterialCommunityIcons name="forum" size={22} color="#4f46e5" />
              <Text style={styles.topBarTitle}>{room}</Text>
            </View>
            <View style={styles.topBarMiddle}>
              {isHost && (
                <View style={styles.hostBadge}>
                  <MaterialCommunityIcons name="server-network" size={12} color="#00e5a0" style={{ marginRight: 6 }} />
                  <Text style={styles.hostBadgeText}>{localIp}</Text>
                </View>
              )}
            </View>
            <View style={styles.topBarRight}>
              {isHost && (
                <TouchableOpacity style={styles.exitBtn} onPress={() => handleStopRoom(room)}>
                  <MaterialCommunityIcons name="delete-outline" size={18} color="#ef4444" />
                </TouchableOpacity>
              )}
              <TouchableOpacity style={styles.exitBtn} onPress={handleLeaveRoom}>
                <MaterialCommunityIcons name="logout-variant" size={18} color="#ef4444" />
              </TouchableOpacity>
            </View>
          </View>

          {/* Messages */}
          <FlatList
            ref={flatListRef}
            data={messages}
            keyExtractor={(item) => item.id}
            style={styles.flex}
            contentContainerStyle={styles.msgListContent}
            onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: true })}
            onLayout={() => flatListRef.current?.scrollToEnd({ animated: true })}
            renderItem={({ item }) => {
              if (item.isSystem) {
                return (
                  <View style={styles.systemMsg}>
                    <MaterialCommunityIcons name="access-point" size={12} color="#4f46e5" />
                    <Text style={styles.systemMsgText}> <Text style={styles.bold}>{item.username}</Text> {item.text}</Text>
                  </View>
                );
              }
              const isMe = item.username === username;
              return (
                <View style={[styles.msgRow, isMe ? styles.myMsgRow : styles.otherMsgRow]}>
                  {!isMe && <Text style={styles.senderLabel}>{item.username}</Text>}
                  <View style={[styles.bubble, isMe ? styles.myBubble : styles.otherBubble]}>
                    <Text style={[styles.bubbleText, isMe ? styles.myBubbleText : styles.otherBubbleText]}>{item.text}</Text>
                    <Text style={[styles.timeText, isMe ? styles.myTime : styles.otherTime]}>
                      {new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </Text>
                  </View>
                </View>
              );
            }}
          />

          {typingUsers.length > 0 && (
            <View style={styles.typingBar}>
              <MaterialCommunityIcons name="dots-horizontal" size={16} color="#4f46e5" />
              <Text style={styles.typingText}> {typingUsers.join(', ')} {typingUsers.length === 1 ? 'is' : 'are'} typing...</Text>
            </View>
          )}

          {/* Presence */}
          <View style={styles.presenceBar}>
            <MaterialCommunityIcons name="account-multiple-check" size={14} color="#4a4a5e" />
            <Text style={styles.presenceLabel}> {activeUsers.length} online: </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ alignItems: 'center' }}>
              {activeUsers.map((u, i) => (
                <View key={i} style={styles.presencePill}>
                  <Text style={styles.presencePillText}>{u.username}</Text>
                </View>
              ))}
            </ScrollView>
          </View>

          {/* Input */}
          <View style={styles.chatInputBar}>
            <TextInput
              style={styles.chatTextInput}
              placeholder="Type a message..."
              placeholderTextColor="#4a4a5e"
              value={inputText}
              onChangeText={handleInputChange}
            />
            <TouchableOpacity style={[styles.sendBtn, !inputText.trim() && styles.sendBtnDisabled]} onPress={handleSendMessage}>
              <MaterialCommunityIcons name="send" size={20} color="#fff" />
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  };

  return <SafeAreaProvider>{renderContent()}</SafeAreaProvider>;
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  bg: { flex: 1, backgroundColor: '#0f0f11' },
  flex: { flex: 1 },

  // ── Setup screen
  setupContainer: {
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: 28,
    paddingTop: 32,
    paddingBottom: 24,
  },
  heroSection: {
    alignItems: 'center',
    paddingTop: 20,
  },
  appTagLine: {
    fontSize: 10,
    fontWeight: '600',
    color: '#94a3b8',
    letterSpacing: 3,
    marginBottom: 12,
  },
  appNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  appName: {
    fontSize: 44,
    fontWeight: '300',
    color: '#f8fafc',
    letterSpacing: -1,
  },
  appNameAccent: {
    fontSize: 44,
    fontWeight: '800',
    color: '#4f46e5',
    letterSpacing: -1,
    marginLeft: 4,
  },
  heroDivider: {
    width: 36,
    height: 2,
    backgroundColor: '#4f46e5',
    borderRadius: 1,
    marginTop: 16,
  },

  // ── Card
  card: {
    backgroundColor: '#16161e',
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: '#22222c',
    elevation: 8,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0f0f11',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#22222c',
    marginBottom: 16,
    paddingHorizontal: 14,
  },
  inputIcon: { marginRight: 10 },
  cardInput: {
    flex: 1,
    fontSize: 15,
    color: '#f8fafc',
    paddingVertical: Platform.OS === 'ios' ? 14 : 11,
  },

  // ── Buttons
  primaryBtn: {
    backgroundColor: '#4f46e5',
    borderRadius: 12,
    paddingVertical: 14,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 6,
    shadowColor: '#4f46e5',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
  },
  primaryBtnDisabled: { backgroundColor: '#1b1b2a', elevation: 0, shadowOpacity: 0 },
  primaryBtnText: { color: '#ffffff', fontWeight: 'bold', fontSize: 16 },

  // ── Dev social
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 8,
  },
  devLabel: {
    fontSize: 12,
    color: '#4a4a5e',
    fontWeight: '500',
  },
  socialRow: {
    flexDirection: 'row',
    gap: 8,
  },
  socialBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#16161e',
    borderWidth: 1,
    borderColor: '#22222c',
    justifyContent: 'center',
    alignItems: 'center',
  },

  // ── Connecting
  centerFill: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 },
  connectingText: { marginTop: 20, fontSize: 14, color: '#94a3b8', textAlign: 'center', letterSpacing: 0.5 },

  // ── Top bar (lobby + chat)
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#0f0f11',
    borderBottomWidth: 1,
    borderBottomColor: '#22222c',
  },
  topBarLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  topBarMiddle: {
    position: 'absolute',
    left: 80,
    right: 80,
    top: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topBarRight: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  topBarTitle: { fontSize: 17, fontWeight: '700', color: '#f8fafc', letterSpacing: 0.3 },
  hostBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(79, 70, 229, 0.1)',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: 'rgba(79, 70, 229, 0.2)',
  },
  hostBadgeText: { fontSize: 10, color: '#4f46e5', fontWeight: '600' },
  exitBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.2)',
  },

  // ── Lobby
  lobbyList: { padding: 16, paddingBottom: 100 },
  sectionHeader: { fontSize: 11, fontWeight: '700', color: '#94a3b8', letterSpacing: 2, marginBottom: 12, textTransform: 'uppercase' },
  emptyBox: { alignItems: 'center', paddingTop: 60 },
  emptyText: { fontSize: 18, fontWeight: '700', color: '#22222c', marginTop: 16, marginBottom: 6 },
  emptySubText: { fontSize: 13, color: '#22222c' },
  roomCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#16161e',
    borderRadius: 16,
    padding: 16,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#22222c',
    elevation: 3,
  },
  roomIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: 'rgba(79, 70, 229, 0.1)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
    borderWidth: 1,
    borderColor: 'rgba(79, 70, 229, 0.2)',
  },
  roomInfo: { flex: 1 },
  roomName: { fontSize: 16, fontWeight: '700', color: '#f8fafc', marginBottom: 4 },
  roomMeta: { flexDirection: 'row', alignItems: 'center' },
  roomMetaText: { fontSize: 12, color: '#94a3b8' },
  roomMetaProtected: { fontSize: 12, color: '#4f46e5' },
  errorBar: {
    position: 'absolute',
    top: '40%',
    left: '8%',
    right: '8%',
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    backgroundColor: '#dc2626',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
    zIndex: 9999,
    elevation: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
  },
  errorBarText: { color: '#ffffff', fontSize: 14, fontWeight: '600', marginLeft: 8, flex: 1 },
  errorCloseBtn: { padding: 4, marginLeft: 8 },
  fab: {
    position: 'absolute',
    bottom: 24,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#4f46e5',
    borderRadius: 28,
    paddingHorizontal: 24,
    paddingVertical: 14,
    elevation: 10,
    shadowColor: '#4f46e5',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    gap: 8,
  },
  fabText: { color: '#fff', fontWeight: '700', fontSize: 15 },

  // ── Modals
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  modalSheet: {
    backgroundColor: '#16161e',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 24,
    paddingBottom: 36,
    borderTopWidth: 1,
    borderColor: '#22222c',
  },
  modalHandle: { width: 40, height: 4, backgroundColor: '#2a2a35', borderRadius: 2, alignSelf: 'center', marginBottom: 20 },
  modalTitle: { fontSize: 20, fontWeight: '800', color: '#f8fafc', textAlign: 'center', marginBottom: 4 },
  modalSubtitle: { fontSize: 13, color: '#94a3b8', textAlign: 'center', marginBottom: 20 },
  modalBtnRow: { flexDirection: 'row', gap: 12, marginTop: 8 },
  cancelBtn: { flex: 1, backgroundColor: '#1c1c24', borderRadius: 12, paddingVertical: 14, alignItems: 'center', borderWidth: 1, borderColor: '#2d2d3a' },
  cancelBtnText: { color: '#94a3b8', fontWeight: '600', fontSize: 15 },
  confirmBtn: { flex: 1, backgroundColor: '#4f46e5', borderRadius: 12, paddingVertical: 14, alignItems: 'center', elevation: 4 },
  confirmBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },

  // ── Chat
  msgListContent: { padding: 16 },
  msgRow: { marginBottom: 14, maxWidth: '78%' },
  myMsgRow: { alignSelf: 'flex-end', alignItems: 'flex-end' },
  otherMsgRow: { alignSelf: 'flex-start', alignItems: 'flex-start' },
  senderLabel: { fontSize: 11, color: '#4f46e5', marginBottom: 4, fontWeight: '700', marginLeft: 10 },
  bubble: { borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10, elevation: 2 },
  myBubble: { backgroundColor: '#4f46e5', borderBottomRightRadius: 4 },
  otherBubble: { backgroundColor: '#16161e', borderBottomLeftRadius: 4, borderWidth: 1, borderColor: '#22222c' },
  bubbleText: { fontSize: 15, lineHeight: 21 },
  myBubbleText: { color: '#fff' },
  otherBubbleText: { color: '#f8fafc' },
  timeText: { fontSize: 9, marginTop: 4, alignSelf: 'flex-end' },
  myTime: { color: 'rgba(255,255,255,0.5)' },
  otherTime: { color: '#4a4a5e' },
  systemMsg: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    marginVertical: 10,
    backgroundColor: 'rgba(79, 70, 229, 0.06)',
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(79, 70, 229, 0.15)',
  },
  systemMsgText: { fontSize: 12, color: '#94a3b8' },
  bold: { fontWeight: '700', color: '#4f46e5' },
  typingBar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 4 },
  typingText: { fontSize: 12, fontStyle: 'italic', color: '#4f46e5' },
  presenceBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderTopWidth: 1,
    borderTopColor: '#22222c',
    backgroundColor: '#0f0f11',
  },
  presenceLabel: { fontSize: 12, color: '#4a4a5e' },
  presencePill: {
    backgroundColor: 'rgba(79, 70, 229, 0.1)',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 3,
    marginRight: 6,
    borderWidth: 1,
    borderColor: 'rgba(79, 70, 229, 0.2)',
  },
  presencePillText: { color: '#4f46e5', fontSize: 11, fontWeight: '700' },
  chatInputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderTopWidth: 1,
    borderTopColor: '#22222c',
    backgroundColor: '#0f0f11',
    gap: 10,
  },
  chatTextInput: {
    flex: 1,
    backgroundColor: '#16161e',
    borderRadius: 22,
    paddingHorizontal: 18,
    paddingVertical: Platform.OS === 'ios' ? 12 : 9,
    color: '#f8fafc',
    fontSize: 15,
    borderWidth: 1,
    borderColor: '#22222c',
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#4f46e5',
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 4,
    shadowColor: '#4f46e5',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
  },
  sendBtnDisabled: { backgroundColor: '#22222c', elevation: 0, shadowOpacity: 0 },
  stopRoomBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.2)',
    marginRight: 8,
    gap: 4,
  },
  stopRoomBtnText: {
    fontSize: 12,
    color: '#ef4444',
    fontWeight: '600',
  },
  infoSocialBtn: {
    position: 'absolute',
    bottom: 46,
    left: 0,
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#16161e',
    borderWidth: 1,
    borderColor: '#22222c',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 999,
  },
  infoScroll: {
    maxHeight: 280,
    marginVertical: 10,
  },
  infoSectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#4f46e5',
    marginTop: 14,
    marginBottom: 6,
  },
  infoText: {
    fontSize: 13,
    color: '#94a3b8',
    lineHeight: 18,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginTop: 10,
    gap: 10,
  },
  stepNumber: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(79, 70, 229, 0.15)',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 2,
    borderWidth: 1,
    borderColor: 'rgba(79, 70, 229, 0.3)',
  },
  stepNumberText: {
    fontSize: 11,
    color: '#4f46e5',
    fontWeight: '700',
  },
  stepText: {
    flex: 1,
    fontSize: 13,
    color: '#94a3b8',
    lineHeight: 18,
  },
});
