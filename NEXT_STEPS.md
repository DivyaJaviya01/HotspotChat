# 🗺️ HotspotChat — Next Steps & Working Plan

> Living plan for future sessions. Check items off as they ship; add notes with dates.
> **Last updated:** 2026-12-20 · **Current release:** [`v1.0.0`](https://github.com/DivyaJaviya01/HotspotChat/releases/tag/v1.0.0)

---

## 📍 Where things stand

**Shipped in v1.0.0**
- Embedded Kotlin WebSocket server (port `3000`) + React Native 0.86 client
- Auto host election, rooms, password-protected rooms, presence, typing indicators
- Auto-join **General** room for the host; newcomers tap it in the Lobby
- In-app share sheet: APK download link + room invites
- Server-side identity, room ownership (creator-only delete), 500-message history cap
- Pure-TS `ChatServer` with 16 Jest tests, strict typecheck, ESLint (0 warnings), CI workflow
- Release workflow: pushing a `v*` tag builds `app-release.apk` and publishes a GitHub Release
- Premium README (SVG banner + 3-screen preview), MIT `LICENSE`

**Known gaps**
- Discovery probes the Wi-Fi gateway only → reliable on **mobile hotspot**, unreliable on a shared router
- Release APK (~53 MB) is signed with the **debug keystore** (fine for sideloading, not store-ready)
- Local Gradle build fails on the dev PC with a Maven Central TLS handshake error (CI build works)
- Old malware-commit SHA may still be cached on GitHub servers even after the force-push purge

---

## Phase 1 — Verify the build on real devices *(do first, ~5 min)*

- [ ] Install [`v1.0.0` APK](https://github.com/DivyaJaviya01/HotspotChat/releases/tag/v1.0.0) on **two Android phones**
- [ ] Phone A: turn on **Mobile Hotspot**; Phone B: connect to it
- [ ] Both: enter username → **Scan Network**
  - [ ] A lands directly in **General** (host badge shows local IP)
  - [ ] B sees **General** in the Lobby, taps it, lands in chat
- [ ] Send messages both ways; check sender names, timestamps, system join/leave lines
- [ ] Typing indicator works within 1.5 s
- [ ] Create a password room → wrong password shows error, right password joins
- [ ] Share icon opens Android share sheet with APK link / invite text
- [ ] Delete button: visible for the room creator only; kicks members when used
- [ ] Airplane mode + hotspot: confirm everything still works with zero internet
- [ ] If anything fails → fix, run checks, tag `v1.0.1` (see Release checklist)

---

## Phase 2 — Quick wins *(next coding session, ~30 min each)*

### 2.1 Slim the APK (~53 MB → target < 25 MB)
- [ ] In `android/app/build.gradle`: `splits { abi { enable true; reset(); universalApk false; include "armeabi-v7a", "arm64-v8a" } }` **or** set `reactNativeArchitectures=arm64-v8a,armeabi-v7a` in `android/gradle.properties`
- [ ] Enable `shrinkResources true` + `minifyEnabled true` (with ProGuard rules) for release — verify app still runs
- [ ] Update `.github/workflows/release.yml` to upload all `app-*-release.apk` outputs (rename to `HotspotChat-vX.Y.Z-arm64.apk`, etc.)
- [ ] Check release asset sizes on GitHub
- **Done when:** arm64 users download a smaller APK that installs and runs

### 2.2 Proper release signing
- [ ] Generate keystore locally: `keytool -genkeypair -v -keystore hotspotchat-release.keystore -alias hotspotchat -keyalg RSA -keysize 2048 -validity 10000`
- [ ] Add `*.keystore` (except debug) to `.gitignore`; back up the keystore somewhere safe (losing it means you can't update installs)
- [ ] Add GitHub repo secrets: `KEYSTORE_BASE64`, `KEYSTORE_PASSWORD`, `KEY_ALIAS`, `KEY_PASSWORD`
- [ ] In `release.yml`: decode keystore → pass via Gradle env vars; in `build.gradle`: release `signingConfigs` reading those env vars (fallback to debug for local)
- [ ] Tag `v1.1.0`, verify asset is signed with release key, document build steps in README

### 2.3 App icon & splash
- [ ] Replace default RN launcher icons in `android/app/src/main/res/mipmap-*` (+ adaptive icon XML)
- [ ] Optional: add a splash screen (dark `#0f0f11` + indigo chat mark)
- [ ] Update README banner/mockups if anything visual changes

### 2.4 Real screenshots
- [ ] Capture the 3 screens on a real phone (Setup → Lobby → Chat)
- [ ] Put them in `assets/screenshots/` and swap/add them next to the SVG preview in README

---

## Phase 3 — Feature backlog *(pick ONE at a time)*

### 3.1 Router Wi-Fi discovery via UDP broadcast ⭐ biggest usability win
Works on any shared Wi-Fi router, not just mobile hotspot.
- [ ] Kotlin (`LocalWebSocketServer.kt` / `WebSocketServerModule.kt`): host binds a `DatagramSocket(3001)` responder that replies `HOTSPOTCHAT:<port>` to `HOTSPOTCHAT_DISCOVER` probes
- [ ] Expose `discoverHost(timeoutMs)` native method; broadcast to `255.255.255.255:3001` and the subnet broadcast address
- [ ] `useChatClient.startDiscoveryAndConnect`: try UDP discovery first → gateway probe → become host
- [ ] Add `CHANGE_WIFI_MULTICAST_STATE` / keep `INTERNET`; test on router + hotspot
- **Done when:** two phones on the same home Wi-Fi find each other without hotspot mode

### 3.2 Chat history persistence
- [ ] Persist rooms/messages per host (AsyncStorage or file) and restore on host startup
- [ ] Cap stored size; add "Clear history" action
- **Done when:** restarting the host app keeps room history

### 3.3 Image & file sharing over the socket
- [ ] Chunked binary frames + size limit (e.g. 2 MB), image picker, inline preview
- **Done when:** a photo sent from one phone shows up on the other

### 3.4 End-to-end encryption for private rooms
- [ ] Derive a key from the room password (PBKDF2) and encrypt message text (AES-GCM) client-side; host stores ciphertext only
- [ ] Show a lock indicator on encrypted rooms
- **Done when:** host/other clients cannot read messages without the password

### 3.5 iOS client
- [ ] `ios/` target exists but hosting is Android-only; add a "Join-only" mode or native iOS WebSocket server
- **Done when:** iPhone can join an Android-hosted room

### 3.6 Polish / small things
- [ ] Remember last username
- [ ] Haptic feedback on send; copy message on long-press
- [ ] Rate-limit / max-length messages in `ChatServer`
- [ ] `__tests__` for `useChatClient` flows with mocked WebSocket

---

## Phase 4 — Launch & profile

- [ ] Pin **HotspotChat** on GitHub profile; add it to profile README
- [ ] Record a 20-second demo clip (two phones chatting in airplane mode 💀)
- [ ] Post on LinkedIn / X / Reddit (`r/androidapps`, `r/opensource`, `r/reactnative`) with the release link
- [ ] Tidy GitHub profile: archive dead 1-commit repos, add README to `Igris`
- [ ] Keep `Arise` moving separately (with Claude) — HotspotChat is the "finished & shareable" flagship

---

## Phase 5 — Security follow-up

- [ ] GitHub → Settings → Sessions / SSH keys / Applications: review, revoke anything unfamiliar
- [ ] Rotate personal access tokens; enable 2FA
- [ ] Check other repos for suspicious commits around **2026-08-04/05** (the HotspotChat tampering used the user's own name/email; a folder-wide search timed out earlier — check per repo)
- [ ] Consider **deleting and recreating** the GitHub repo (or ask GitHub Support) to flush the old malware-commit SHA from GitHub's cache — the force-push removed it from history, not necessarily from cached views
- [ ] Never commit keystores/secrets; keep `.gitignore` current

---

## ✅ Release checklist (template)

```sh
# 1. Run all checks locally
npm run typecheck && npm run lint -- --max-warnings 0 && npm test

# 2. Commit & push
git add -A && git commit -m "feat: ..." && git push origin main

# 3. Tag the release (replace version)
git tag v1.0.1 && git push origin v1.0.1

# 4. Wait for the "Release APK" workflow, then verify
#    https://github.com/DivyaJaviya01/HotspotChat/releases
```

- [ ] CI workflow green on `main`
- [ ] Release workflow green; APK attached to the tag
- [ ] Install the new APK on a phone and smoke-test the changed area
- [ ] Update this file + README roadmap checkboxes

---

## 📝 Session log

| Date | What happened |
| :--- | :--- |
| 2026-12-20 | Uncommitted `src/` refactor committed; room-delete authorization + tests added (16 tests); malware zip purged from full git history; force-pushed cleaned `main`; added General auto-room, share buttons, release workflow; fixed workflow (`setup-android` removed); published `v1.0.0` with APK; premium README + SVG assets + MIT LICENSE; created this plan. |
