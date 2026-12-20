import { DeviceEventEmitter, EmitterSubscription, NativeModules } from 'react-native';
import { SERVER_PORT } from '../protocol';
import { ChatServer } from './ChatServer';

const { WebSocketServerModule } = NativeModules;

export interface HostHandle {
  localIp: string;
  stop: () => Promise<void>;
}

/**
 * Start the native WebSocket server on this device and route its events
 * into a ChatServer instance. Android only (see android/.../LocalWebSocketServer.kt).
 */
export async function startHost(port: number = SERVER_PORT): Promise<HostHandle> {
  await WebSocketServerModule.startServer(port);
  const localIp: string = await WebSocketServerModule.getLocalIPAddress();

  const server = new ChatServer((connectionId, payload) => {
    WebSocketServerModule.sendToClient(connectionId, payload).catch(() => {});
  });

  const subscriptions: EmitterSubscription[] = [
    DeviceEventEmitter.addListener('onConnectionOpen', (e) => server.handleConnect(e.connectionId)),
    DeviceEventEmitter.addListener('onConnectionClose', (e) => server.handleDisconnect(e.connectionId)),
    DeviceEventEmitter.addListener('onMessageReceived', (e) => server.handleRaw(e.connectionId, e.message)),
    DeviceEventEmitter.addListener('onError', (e) => console.warn('Host server error:', e.error)),
  ];

  return {
    localIp,
    stop: async () => {
      subscriptions.forEach((s) => s.remove());
      await WebSocketServerModule.stopServer().catch(() => {});
    },
  };
}

/** Stop a server that may have been left running (e.g. after a crash/reload). */
export async function stopAnyHost(): Promise<void> {
  await WebSocketServerModule?.stopServer?.().catch(() => {});
}

/** Wi-Fi gateway address, or '0.0.0.0' when this device is the hotspot itself. */
export async function getGatewayIp(): Promise<string> {
  return WebSocketServerModule.getGatewayIPAddress();
}
