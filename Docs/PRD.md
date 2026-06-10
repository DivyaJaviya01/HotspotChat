# 📱 Product Requirements Document (PRD)
## Project: Offline LAN Chat (Hotspot-Based)

---

## 🎯 Objective

Build a **fully offline, real-time chat application** for Android where:

- All users install the same APK
- Devices connect via hotspot (LAN)
- No internet or cloud backend required
- One device automatically becomes host
- All users can join chat rooms seamlessly

---

## 👤 Target Users

- Students / classrooms
- Teams in offline environments
- Events, hackathons, LAN groups
- Areas with poor or no internet

---

## 🚀 Core Features (MVP)

### 1. User Entry
- Simple username input (no signup)
- Optional: lightweight password (local only)

---

### 2. Room System
- User enters a **room name**
- Users with same room join same chat

---

### 3. Real-time Messaging
- Instant message send/receive
- Broadcast to all users in room
- Sender identification

---

### 4. Auto Host Detection
- If no server exists → device becomes host
- If server exists → connect as client

---

### 5. Hotspot-Based Networking
- Works only on LAN (WiFi hotspot)
- No internet dependency

---

### 6. Host Participation
- Host can send/receive messages like normal user

---

## ❌ Out of Scope (MVP)

- Media sharing (images/videos)
- Push notifications
- Persistent database
- Encryption
- Multi-room tabs
- Background execution

---

## 📊 Success Criteria

- Devices connect within **< 2 seconds**
- Message latency **< 200ms**
- Works with **5–10 devices reliably**
- Zero crashes during session

---

## ⚙️ User Flow

### First User (Host)

1. Opens app
2. No server found
3. Becomes host automatically
4. Enters username + room
5. Starts chatting

---

### Other Users (Clients)

1. Connect to hotspot
2. Open app
3. Server detected automatically
4. Enter username + room
5. Join chat instantly

---

## 🧪 Edge Cases

- Host disconnects → session ends
- Multiple hosts attempted → only one survives (port binding)
- Network drop → reconnect logic required

---

## 🔐 Security (Basic)

- No authentication (MVP)
- Open LAN communication
- No encryption

---

## 📅 Milestones

| Phase   | Deliverable             |
|---------|-------------------------|
| Phase 1 | UI + basic chat         |
| Phase 2 | WebSocket communication |
| Phase 3 | Host detection          |
| Phase 4 | Hotspot testing         |
| Phase 5 | APK build               |

---

## 🧠 Product Philosophy

- **Offline-first**
- **Zero configuration**
- **Instant connection**
- **Minimal UI, maximum function**
