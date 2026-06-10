# ⚙️ Tech Stack Document

## Project: Offline LAN Chat

---

## 📱 Mobile Framework

### React Native CLI

Why:
- Native performance
- Access to low-level networking
- Background service support (future)

---

## 🔌 Networking

### WebSocket

Library:
- react-native-websocket (or native WebSocket API)

Why:
- Real-time communication
- Lightweight vs Socket.io

---

## 🖥️ Server (Inside App)

### Native WebSocket Server

Options:

1. Java-based WebSocket server
2. Kotlin + Ktor (recommended)

Why:
- No Node.js dependency
- Better Android compatibility

---

## 🧠 State Management

- useState / useReducer (MVP)
- No Redux needed

---

## 📦 Storage (Optional)

- AsyncStorage (for username)
- No DB required for MVP

---

## 🛠️ Development Tools

- Android Studio
- Node.js (only for tooling, not runtime)
- React Native CLI

---

## 📡 Networking Assumptions

- Host IP: 192.168.43.1 (standard Android AP gateway IP)
- Port: 3000

---

## 🔐 Permissions (Android)

Required:

- INTERNET
- ACCESS_WIFI_STATE
- CHANGE_WIFI_STATE

---

## 📦 Build Tools

- Gradle (default)
- APK build via:

```bash
cd android
./gradlew assembleRelease
```

---

## 🧪 Testing Setup

- 2–5 physical devices
- One hotspot provider
- Same APK on all devices

---

## ⚠️ Constraints

| Area | Limitation |
|------|------------|
| Node.js | Not used |
| Internet | Not required |
| Background tasks | Limited |
| Scaling | ~10 users |

---

## 🔄 Future Stack Upgrades

- WebRTC (P2P)
- SQLite (local persistence)
- mDNS (auto discovery)
- Encryption layer

---

## 🧠 Philosophy

- Keep stack minimal
- Avoid unnecessary dependencies
- Optimize for offline reliability
