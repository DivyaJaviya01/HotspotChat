# 🧠 System Design Document

## Project: Offline LAN Chat

---

## 🏗️ High-Level Architecture

    Host Device

┌─────────────────────┐
│ WebSocket Server    │
│ Room Manager        │
│ Message Dispatcher  │
└─────────┬───────────┘
          │
  WiFi Hotspot (LAN)
          │
┌─────────┼───────────┐
▼         ▼           ▼
Client  Client      Client


---

## 🔁 Core Design Pattern

### Dual Role System

Each device runs:

- Client module (always active)
- Server module (only if host)

---

## 🧩 Modules

### 1. Network Layer

Handles:
- WebSocket connections
- Server discovery
- Reconnection logic

---

### 2. Server Module (Host Only)

Responsibilities:
- Accept connections
- Maintain rooms
- Broadcast messages
- Track users

---

### 3. Client Module

Responsibilities:
- Connect to server
- Send messages
- Receive updates

---

### 4. Room Manager

Data structure:

```json
rooms = {
  "room1": {
    "users": [],
    "messages": []
  }
}
```

---

### 5. Message Flow

```
Client → Server → Broadcast → All Clients
```

---

## 🔍 Host Detection Logic

### Step Flow

1. Try connect to 192.168.43.1:3000 (or hotspot gateway IP)
2. If success → CLIENT
3. If fail → start server → HOST
4. Connect to localhost

---

## 📡 Networking Strategy

### Protocol: WebSocket

Why:
- Lightweight
- Real-time
- Works well on LAN

---

## 🧪 Connection Lifecycle

### Client

- CONNECT
- JOIN_ROOM
- SEND_MESSAGE
- RECEIVE_MESSAGE
- DISCONNECT

---

### Server

- ACCEPT_CONNECTION
- REGISTER_USER
- ADD_TO_ROOM
- BROADCAST_MESSAGE

---

## 🔄 Reconnection Strategy

- Retry every 2–3 seconds
- If host dies → no auto re-election (MVP)

---

## ⚠️ Failure Handling

| Scenario | Behavior |
|----------|---------|
| Host closes app | Chat ends |
| Network drop | Retry connection |
| Duplicate host | Port binding prevents conflict |

---

## 📦 Data Format

### Message

```json
{
  "id": "string",
  "user": "string",
  "room": "string",
  "text": "string",
  "timestamp": 123456789
}
```

---

### Events

```
JOIN_ROOM
NEW_MESSAGE
USER_CONNECTED
USER_DISCONNECTED
```

---

## 🎯 Design Goals

- Low latency
- Minimal overhead
- Deterministic behavior
- Easy debugging

---

## 🚫 Avoided Complexity

- No distributed consensus
- No P2P mesh
- No CRDTs

---

## 🔮 Future Design Extensions

- Host migration
- Message persistence
- Encryption layer
- Peer-to-peer fallback
