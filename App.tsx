import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useChatClient } from './src/client/useChatClient';
import { ChatScreen } from './src/screens/ChatScreen';
import { ConnectingScreen } from './src/screens/ConnectingScreen';
import { LobbyScreen } from './src/screens/LobbyScreen';
import { SetupScreen } from './src/screens/SetupScreen';

export default function App() {
  const client = useChatClient();

  const screen = (() => {
    switch (client.step) {
      case 'setup':
        return <SetupScreen username={client.username} onUsernameChange={client.setUsername} onStart={client.start} />;
      case 'connecting':
        return <ConnectingScreen status={client.connStatus} />;
      case 'lobby':
        return <LobbyScreen client={client} />;
      case 'chat':
        return <ChatScreen client={client} />;
    }
  })();

  return <SafeAreaProvider>{screen}</SafeAreaProvider>;
}
