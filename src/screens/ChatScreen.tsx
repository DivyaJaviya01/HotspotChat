import React, { useRef, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StatusBar,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { ChatClient } from '../client/useChatClient';
import { TopBar } from '../components/TopBar';
import { Message } from '../protocol';
import { colors, styles, ui } from '../theme/styles';
import { shareRoomInvite } from '../share';

const formatTime = (ts: number) => new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

function MessageItem({ item, me }: { item: Message; me: string }) {
  if (item.isSystem) {
    return (
      <View style={styles.systemMsg}>
        <MaterialCommunityIcons name="access-point" size={12} color={colors.accent} />
        <Text style={styles.systemMsgText}>
          {' '}
          <Text style={styles.bold}>{item.username}</Text> {item.text}
        </Text>
      </View>
    );
  }
  const isMe = item.username === me;
  return (
    <View style={[styles.msgRow, isMe ? styles.myMsgRow : styles.otherMsgRow]}>
      {!isMe && <Text style={styles.senderLabel}>{item.username}</Text>}
      <View style={[styles.bubble, isMe ? styles.myBubble : styles.otherBubble]}>
        <Text style={[styles.bubbleText, isMe ? styles.myBubbleText : styles.otherBubbleText]}>{item.text}</Text>
        <Text style={[styles.timeText, isMe ? styles.myTime : styles.otherTime]}>{formatTime(item.timestamp)}</Text>
      </View>
    </View>
  );
}

export function ChatScreen({ client }: { client: ChatClient }) {
  const [input, setInput] = useState('');
  const listRef = useRef<FlatList<Message> | null>(null);
  const scrollToEnd = () => listRef.current?.scrollToEnd({ animated: true });

  const onChange = (text: string) => {
    setInput(text);
    client.onInputActivity();
  };

  const onSend = () => {
    if (client.sendMessage(input)) setInput('');
  };

  const actions = [
    { icon: 'share-variant', tone: 'neutral' as const, onPress: () => shareRoomInvite(client.room) },
    ...(client.roomOwnedByMe ? [{ icon: 'delete-outline', onPress: () => client.deleteRoom(client.room) }] : []),
    { icon: 'logout-variant', onPress: client.leaveRoom },
  ];
  const typing = client.typingUsers;

  return (
    <SafeAreaView style={styles.bg}>
      <StatusBar barStyle="light-content" backgroundColor={colors.bg} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.flex}>
        <TopBar icon="forum" title={client.room} hostIp={client.isHost ? client.localIp : undefined} actions={actions} />

        <FlatList
          ref={listRef}
          data={client.messages}
          keyExtractor={(item) => item.id}
          style={styles.flex}
          contentContainerStyle={styles.msgListContent}
          onContentSizeChange={scrollToEnd}
          onLayout={scrollToEnd}
          renderItem={({ item }) => <MessageItem item={item} me={client.username} />}
        />

        {typing.length > 0 && (
          <View style={styles.typingBar}>
            <MaterialCommunityIcons name="dots-horizontal" size={16} color={colors.accent} />
            <Text style={styles.typingText}>
              {' '}
              {typing.join(', ')} {typing.length === 1 ? 'is' : 'are'} typing...
            </Text>
          </View>
        )}

        <View style={styles.presenceBar}>
          <MaterialCommunityIcons name="account-multiple-check" size={14} color={colors.placeholder} />
          <Text style={styles.presenceLabel}> {client.activeUsers.length} online: </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={ui.rowCenter}>
            {client.activeUsers.map((u) => (
              <View key={u.username} style={styles.presencePill}>
                <Text style={styles.presencePillText}>{u.username}</Text>
              </View>
            ))}
          </ScrollView>
        </View>

        <View style={styles.chatInputBar}>
          <TextInput
            style={styles.chatTextInput}
            placeholder="Type a message..."
            placeholderTextColor={colors.placeholder}
            value={input}
            onChangeText={onChange}
          />
          <TouchableOpacity style={[styles.sendBtn, !input.trim() && styles.sendBtnDisabled]} onPress={onSend}>
            <MaterialCommunityIcons name="send" size={20} color="#fff" />
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
