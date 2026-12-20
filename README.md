# ⚡ HotspotChat

Decentralized, Off-Grid, Real-Time Mobile Chat over Local networks. **Zero Internet Required!**

HotspotChat is a lightweight, high-performance messaging application designed for offline environments (festivals, emergency zones, subways, or wilderness). It dynamically scans your local network, auto-discovers or starts a local WebSocket server on your Android device, and allows anyone on the same network to join rooms and chat instantly.

---

## 📲 Try it in 30 seconds

1. **Install the app** on two Android phones: [latest release APK](https://github.com/DivyaJaviya01/HotspotChat/releases/latest) *(or build it yourself — see below)*.
2. Turn on **Mobile Hotspot** on one phone and connect the other phone to it.
3. Open the app on both, pick a username and tap **Scan Network**.
4. The first phone becomes the host and drops straight into the **General** room. On the other phone, tap **General** in the Lobby and chat.
5. Use the **share** icon in the room to send a friend the download link + invite steps.

---

## ✨ Features

* **🌐 100% Offline**: Works entirely on local Wi-Fi or mobile hotspot networks. No active internet or cell carrier required.
* **🔄 Zero-Config Auto-Discovery**: Tapping "Scan Network" automatically detects the gateway IP to locate active hosts, or promotes you to host if you are the first device.
* **🚪 Ready-Made General Room**: The host lands in "General" automatically, so newcomers always see a room to tap instead of an empty lobby.
* **📤 Share App & Invite**: Native Android share sheet for the APK download link and room invites — one tap to hand it to a friend.
* **📦 Downloadable APK**: Every `v*` tag triggers `.github/workflows/release.yml`, which builds the release APK and attaches it to a GitHub Release.
* **📱 Embedded Kotlin Server**: Runs a native lightweight WebSocket server right inside the host's Android system.
* **🔒 Secure Lobby Rooms**: Create public rooms or protect them with password authentication.
* **💬 Dynamic Chat State**: Supports active room user presence lists and real-time typing indicators.
* **🎨 Premium Dark UI**: Curated sleek dark mode, harmonized HSL Indigo accents, responsive modals, and modern layout.
* **ℹ️ Embedded Help Guide**: Built-in interactive user guide modal detailing connection procedures.

---

## 🛠️ Tech Stack

* **Frontend Framework**: React Native (0.86.0) + TypeScript
* **Native Module**: Custom Java/Kotlin WebSocket Server Module
* **Icons**: React Native Vector Icons (Material Community Icons)
* **Styling**: Scoped React Native StyleSheet

---

## 📐 How it Works

```mermaid
sequenceDiagram
    participant User A (Host)
    participant User B (Client)
    Note over User A, User B: Connected to User A's mobile Hotspot
    User B->>User B: Tap "Scan Network"
    User B->>User B: Resolve Gateway IP address
    User B->>User A: Attempt WebSocket connection on Port 3000
    User A-->>User B: Accept connection
    Note over User A, User B: WebSockets active over Local IP.
```

1. **Network Mesh**: One device turns on Mobile Hotspot; other devices connect to it. Alternatively, all devices connect to the same router.
2. **Server Promotion**: The first device to scan starts a local server on port `3000` using Android's socket libraries.
3. **Gateway Discovery**: Connecting devices query the default gateway of their Wi-Fi interface, find the host machine's local IP, and establish persistent socket connections.
4. **Data Broadcasts**: Rooms, messages, and user states are broadcast across the local WebSocket network instantly.

---

## 🚀 Setup & Execution

### Prerequisites

* [Android SDK](https://developer.android.com/studio) installed.
* [Node.js](https://nodejs.org/) (version `>= 22.11.0`).
* Physical Android device (recommended) or Emulator.

### Getting Started

1. **Clone the Repository**
   ```sh
   git clone https://github.com/DivyaJaviya01/HotspotChat.git
   cd HotspotChat
   ```

2. **Install Dependencies**
   ```sh
   npm install
   ```

3. **Start the Metro Server**
   ```sh
   npm start
   ```

4. **Run on Connected Android Device**
   Ensure USB debugging is enabled and your device is connected via USB.
   ```sh
   npm run android
   ```

5. **Local Port Forwarding (If using USB debugging for testing)**
   ```sh
   adb reverse tcp:8081 tcp:8081
   ```

6. **Build a Debug APK**
   ```sh
   cd android && ./gradlew assembleDebug
   # output: android/app/build/outputs/apk/debug/app-debug.apk
   ```

### Tests & CI

```sh
npm run typecheck   # tsc --noEmit
npm run lint        # eslint
npm test            # jest (server protocol + App smoke test)
```

CI runs the same three checks on every push to `main` and on pull requests (`.github/workflows/ci.yml`).

---

## 🧭 Architecture

```
src/
  protocol.ts            Wire protocol types + encode/decode
  server/
    ChatServer.ts        Pure TS room/message logic (identity taken from the connection, not the frame)
    nativeHost.ts        Starts the Kotlin WebSocket server and pipes its events into ChatServer
  client/
    useChatClient.ts     All client state: discovery, host fallback, lobby, chat, typing
  screens/               SetupScreen, ConnectingScreen, LobbyScreen, ChatScreen (views only)
  components/TopBar.tsx  Shared header
  theme/styles.ts        Colors + stylesheet
android/.../LocalWebSocketServer.kt   Embedded Java-WebSocket server on port 3000
```

The server never trusts `username` or `room` fields in later frames — they come from the connection's own `join` record. Rooms can only be deleted by the connection that created them; if that connection leaves, the room becomes ownerless and is removed once empty.

### Known limitation

Discovery probes the Wi-Fi gateway on port `3000`. That works when devices join the **host device's mobile hotspot** (gateway = host). On a normal Wi-Fi router the gateway is the router, so two devices can both decide to become host; UDP broadcast discovery on the LAN would be the next step.

### Security note

An unauthorized commit in August 2026 added a `Chat-Hotspot-1.1.zip` archive to this repository. It was removed and purged from git history. Do not use any old clone or archive containing that file.

---

## 🔒 License

Made with ❤️ by [Divya Javiya](https://github.com/DivyaJaviya01). Open-sourced under the MIT License.
