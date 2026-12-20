<div align="center">
  <img src="assets/banner.svg" alt="HotspotChat — real-time chat over Wi-Fi or mobile hotspot, zero internet required" width="100%" />
</div>

<h3 align="center">Talk to people nearby — no internet, no servers, no accounts.</h3>

<p align="center">
  <a href="https://github.com/DivyaJaviya01/HotspotChat/releases/latest"><img src="https://img.shields.io/badge/Download_Android_APK-4f46e5?style=for-the-badge&logo=android&logoColor=white" alt="Download Android APK" /></a>
  <a href="#-try-it-in-30-seconds"><img src="https://img.shields.io/badge/Try_it_in_30_seconds-12121b?style=for-the-badge&logo=readme&logoColor=white" alt="Try it in 30 seconds" /></a>
</p>

<p align="center">
  <a href="https://github.com/DivyaJaviya01/HotspotChat/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/DivyaJaviya01/HotspotChat/ci.yml?branch=main&style=for-the-badge&label=CI&labelColor=0f0f11&color=4f46e5" alt="CI status" /></a>
  <a href="https://github.com/DivyaJaviya01/HotspotChat/releases/latest"><img src="https://img.shields.io/github/v/release/DivyaJaviya01/HotspotChat?style=for-the-badge&label=release&labelColor=0f0f11&color=4f46e5" alt="Latest release" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/DivyaJaviya01/HotspotChat?style=for-the-badge&labelColor=0f0f11&color=4f46e5" alt="MIT license" /></a>
  <img src="https://img.shields.io/badge/Android-7.0%2B-4f46e5?style=for-the-badge&logo=android&logoColor=white&labelColor=0f0f11" alt="Android 7.0+" />
</p>

<p align="center">
  <img src="https://img.shields.io/badge/React_Native-0.86-4f46e5?style=for-the-badge&logo=react&logoColor=white&labelColor=0f0f11" alt="React Native 0.86" />
  <img src="https://img.shields.io/badge/TypeScript-strict-4f46e5?style=for-the-badge&logo=typescript&logoColor=white&labelColor=0f0f11" alt="TypeScript strict" />
  <img src="https://img.shields.io/badge/Kotlin-embedded_server-4f46e5?style=for-the-badge&logo=kotlin&logoColor=white&labelColor=0f0f11" alt="Kotlin embedded server" />
  <img src="https://img.shields.io/badge/PRs-welcome-4f46e5?style=for-the-badge&logo=git&logoColor=white&labelColor=0f0f11" alt="PRs welcome" />
</p>

<p align="center">
  <b>HotspotChat</b> turns any Android phone into a tiny chat server. One tap starts a local WebSocket
  server on the device; everyone on the same hotspot or Wi-Fi joins rooms, sends messages and sees
  who is online — completely offline.
</p>

---

## 🎬 See it

<div align="center">
  <img src="assets/screens.svg" alt="HotspotChat in three steps: pick a username, tap Scan Network, chat in General" width="100%" />
</div>

## ✨ Why HotspotChat

| 📡 Zero internet | 🔐 Private rooms | ⚡ Instant hosting |
| :---: | :---: | :---: |
| No cell data, router or cloud account needed. Everything flows over the local hotspot or LAN. | Lock any room with a password. Identity is enforced server-side, so nobody can post as another user. | The first device to tap **Scan Network** becomes the host and lands straight in **General**. Everyone else just taps the room. |
| 📤 Share in one tap | 🧠 Smart room ownership | 🧪 Tested on every push |
| The share sheet sends the APK link or a full room invite with install + connection steps already written. | Only the room's creator can delete it; abandoned rooms clean themselves up automatically. | Protocol logic is pure TypeScript, covered by 16 Jest tests, strict `tsc` and ESLint with zero warnings in CI. |

## 🚀 Try it in 30 seconds

> **You need:** two or more Android phones (7.0+) and a **mobile hotspot**.

1. **Install** the app on every phone → [**latest APK**](https://github.com/DivyaJaviya01/HotspotChat/releases/latest)
2. **Turn on Mobile Hotspot** on one phone (the host) and connect the others to it.
3. **Open HotspotChat** on each phone, pick a username and tap **Scan Network**.
4. The first phone becomes the host and opens in the **General** room. On the others, tap **General** in the Lobby.
5. **Chat.** Tap the share icon in a room to send a friend the download link and invite steps.

> [!NOTE]
> Discovery probes the Wi-Fi gateway on port `3000`, which is reliable in **mobile hotspot mode** (gateway = host). On a shared router the gateway is the router itself, so more than one device may decide to become host. UDP broadcast discovery for router-based Wi-Fi is on the [roadmap](#-roadmap).

---

## 🛰️ How it works

```mermaid
sequenceDiagram
    autonumber
    participant H as Host phone
    participant G as Guest phone
    Note over H,G: Both phones on the same hotspot / Wi-Fi
    H->>H: Tap Scan Network → no host found → start Kotlin WebSocket server on :3000
    H->>H: Auto-create & join "General"
    G->>G: Tap Scan Network → read gateway IP
    G->>H: Try ws://<gateway>:3000
    H-->>G: rooms_list → [General]
    G->>H: Join "General"
    H-->>G: message_history + users_list
    G->>H: send_message
    H-->>G: Broadcast to every member of the room
```

| Step | What happens on the device |
| :--- | :--- |
| **Discovery** | The app reads the Wi-Fi gateway IP and tries a WebSocket on port `3000`. If nothing answers, it starts its own server. |
| **Hosting** | A native Kotlin `WebSocketServer` (Java-WebSocket) binds port `3000`, emits connection/message events to JS, and `ChatServer` handles rooms and history. |
| **Messaging** | Frames are tiny JSON objects (`get_rooms`, `join`, `send_message`, `typing_start` …). History is kept in memory, capped at 500 messages per room. |

---

## 🧱 Architecture

```text
src/
├── protocol.ts              Wire types + encode/decode (shared by host and guests)
├── share.ts                 Native share sheet: APK link + room invites
├── server/
│   ├── ChatServer.ts        Pure TS: rooms, ownership, history, identity (no React Native imports)
│   └── nativeHost.ts        Bridges Kotlin WebSocket events → ChatServer
├── client/
│   └── useChatClient.ts     Discovery, host fallback, lobby, chat and typing state
├── screens/                 SetupScreen · ConnectingScreen · LobbyScreen · ChatScreen
├── components/TopBar.tsx    Host badge + actions (share, delete, leave)
└── theme/styles.ts          Palette + stylesheet

android/app/src/main/java/com/hotspotchatmobile/
├── LocalWebSocketServer.kt  Embedded WebSocket server (port 3000)
├── WebSocketServerModule.kt Native module: start/stop/send, local IP, gateway IP
└── WebSocketServerPackage.kt Registers the module
```

**Security model**

- **Server-side identity** — `username` and `room` sent in later frames are ignored; the host uses the connection's own `join` record.
- **Room ownership** — only the connection that created a room can delete it. If the creator disconnects, the room is released and removed once it is empty.
- **Bounded memory** — per-room history is capped (500 messages); malformed frames are ignored, never crash the server.
- **Local only** — traffic never leaves the LAN and is not encrypted; use private rooms for anything sensitive on a shared network.

---

## 🛠️ Development

<details open>
<summary><b>Run from source</b></summary>

```bash
git clone https://github.com/DivyaJaviya01/HotspotChat.git
cd HotspotChat
npm install
npm start            # terminal 1 — Metro bundler
npm run android      # terminal 2 — install on device / emulator
```

Using USB debugging on a physical device? Forward Metro's port if needed:

```bash
adb reverse tcp:8081 tcp:8081
```

</details>

<details>
<summary><b>Build the APK</b></summary>

```bash
cd android
./gradlew assembleRelease
# → android/app/build/outputs/apk/release/app-release.apk
```

</details>

<details>
<summary><b>Checks & CI</b></summary>

```bash
npm run typecheck    # tsc --noEmit
npm run lint         # eslint . --max-warnings 0
npm test             # jest — 16 tests
```

| Workflow | Trigger | What it does |
| :--- | :--- | :--- |
| **CI** · `.github/workflows/ci.yml` | Push to `main`, every PR | `npm ci` → typecheck → lint → tests |
| **Release APK** · `.github/workflows/release.yml` | Push a `v*` tag | Builds the release APK and attaches it to a GitHub Release |

Cut a new release:

```bash
git tag v1.0.1
git push origin v1.0.1
```

</details>

---

## 🗺️ Roadmap

- [x] Embedded Kotlin WebSocket server, auto host election
- [x] Rooms, password-protected rooms, presence, typing indicators
- [x] Server-side identity, room ownership and bounded history
- [x] Auto-join **General** room, share-sheet invites, one-tag APK releases
- [ ] UDP broadcast discovery for router-based Wi-Fi (no hotspot needed)
- [ ] Persist conversations locally across restarts
- [ ] Image & file sharing over the socket
- [ ] End-to-end encryption for private rooms
- [ ] iOS client

📋 **Detailed working plan, session notes and release checklist:** [`NEXT_STEPS.md`](NEXT_STEPS.md)

---

## 🔐 Security note

An unauthorized commit in **August 2026** added a `Chat-Hotspot-1.1.zip` archive to this repository. It was removed and **purged from the entire git history** on 20 December 2026. Do not use old clones or archives that contain that file.

## 🤝 Contributing

Issues and PRs are welcome! Run `npm run typecheck && npm run lint && npm test` before opening a PR. Protocol changes belong in `src/protocol.ts` with matching tests in `__tests__/ChatServer.test.ts`.

## 📄 License

MIT © [Divya Javiya](https://github.com/DivyaJaviya01)

<div align="center">
  <sub>Built with ☕ and zero bars of signal — <a href="https://github.com/DivyaJaviya01/HotspotChat/stargazers">drop a ⭐ if someone nearby can use this</a></sub>
</div>
