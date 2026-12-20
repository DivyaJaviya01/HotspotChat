import { Share } from 'react-native';

export const APP_RELEASE_URL = 'https://github.com/DivyaJaviya01/HotspotChat/releases/latest';

/** Share the app itself: download link + one-line pitch. */
export function shareApp(): Promise<unknown> {
  return Share.share({
    title: 'HotspotChat',
    message:
      'HotspotChat — offline chat over Wi-Fi / mobile hotspot, no internet needed.\n' +
      `Download the Android app: ${APP_RELEASE_URL}`,
  });
}

/** Invite someone on the same Wi-Fi / hotspot into a room. */
export function shareRoomInvite(room: string): Promise<unknown> {
  return Share.share({
    title: `Join ${room} on HotspotChat`,
    message:
      `Chat with me in the "${room}" room on HotspotChat.\n` +
      `1. Install the app: ${APP_RELEASE_URL}\n` +
      '2. Connect to the same Wi-Fi or my mobile hotspot\n' +
      `3. Open the app, enter a username, tap "Scan Network" and join "${room}".`,
  });
}
