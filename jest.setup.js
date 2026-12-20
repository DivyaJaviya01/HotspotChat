/* global jest */
import { NativeModules } from 'react-native';

// Native WebSocket server module (Android only) — stub it for tests.
NativeModules.WebSocketServerModule = {
  startServer: jest.fn(() => Promise.resolve('Server started')),
  stopServer: jest.fn(() => Promise.resolve('Server stopped')),
  sendToClient: jest.fn(() => Promise.resolve(true)),
  broadcast: jest.fn(() => Promise.resolve(true)),
  getLocalIPAddress: jest.fn(() => Promise.resolve('192.168.43.1')),
  getGatewayIPAddress: jest.fn(() => Promise.resolve('0.0.0.0')),
};

jest.mock('react-native-safe-area-context', () =>
  require('react-native-safe-area-context/jest/mock').default,
);
