import React, { useState } from 'react';
import {
  Animated,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  RefreshControl,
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
import { RoomInfo } from '../protocol';
import { colors, styles, ui } from '../theme/styles';
import { shareApp } from '../share';

const sheetBehavior = Platform.OS === 'ios' ? 'padding' : 'height';

export function LobbyScreen({ client }: { client: ChatClient }) {
  const [createName, setCreateName] = useState('');
  const [createPassword, setCreatePassword] = useState('');
  const [selectedRoom, setSelectedRoom] = useState<RoomInfo | null>(null);
  const [joinPassword, setJoinPassword] = useState('');

  const openCreate = () => {
    setCreateName('');
    setCreatePassword('');
    client.showError('');
    client.setShowCreateModal(true);
  };

  const tapRoom = (room: RoomInfo) => {
    client.showError('');
    if (room.hasPassword) {
      setSelectedRoom(room);
      setJoinPassword('');
      client.setShowJoinModal(true);
    } else {
      client.joinRoom(room.name);
    }
  };

  const confirmJoin = () => {
    if (!selectedRoom) return;
    client.setShowJoinModal(false);
    client.joinRoom(selectedRoom.name, joinPassword);
  };

  return (
    <SafeAreaView style={styles.bg}>
      <StatusBar barStyle="light-content" backgroundColor={colors.bg} />
      <TopBar
        icon="home-variant-outline"
        title="Lobby"
        hostIp={client.isHost ? client.localIp : undefined}
        actions={[
          { icon: 'share-variant', tone: 'neutral', onPress: shareApp },
          { icon: 'logout-variant', onPress: client.disconnect },
        ]}
      />

      <FlatList
        data={client.availableRooms}
        keyExtractor={(item) => item.name}
        style={styles.flex}
        contentContainerStyle={styles.lobbyList}
        refreshControl={
          <RefreshControl
            refreshing={client.refreshing}
            onRefresh={client.refreshRooms}
            colors={[colors.accent]}
            tintColor={colors.accent}
          />
        }
        ListHeaderComponent={
          <Text style={styles.sectionHeader}>
            <MaterialCommunityIcons name="door-open" size={14} color={colors.accent} /> Available Rooms
          </Text>
        }
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <MaterialCommunityIcons name="door-closed-lock" size={48} color="#22222c" />
            <Text style={styles.emptyText}>No rooms yet</Text>
            <Text style={styles.emptySubText}>Create one below to get started</Text>
          </View>
        }
        renderItem={({ item }) => (
          <TouchableOpacity style={styles.roomCard} onPress={() => tapRoom(item)} activeOpacity={0.7}>
            <View style={styles.roomIcon}>
              <MaterialCommunityIcons name={item.hasPassword ? 'lock' : 'forum-outline'} size={22} color={colors.accent} />
            </View>
            <View style={styles.roomInfo}>
              <Text style={styles.roomName}>{item.name}</Text>
              <View style={styles.roomMeta}>
                <MaterialCommunityIcons name="account-multiple" size={12} color={colors.muted} />
                <Text style={styles.roomMetaText}> {item.memberCount} online</Text>
                {item.hasPassword && <Text style={styles.roomMetaProtected}>  · Protected</Text>}
              </View>
            </View>
            <MaterialCommunityIcons name="chevron-right" size={22} color={colors.accent} />
          </TouchableOpacity>
        )}
      />

      {!!client.lobbyError && (
        <Animated.View style={[styles.errorBar, { opacity: client.errorFade }]}>
          <MaterialCommunityIcons name="alert-circle-outline" size={18} color="#fff" />
          <Text style={styles.errorBarText}>{client.lobbyError}</Text>
          <TouchableOpacity onPress={() => client.showError('')} style={styles.errorCloseBtn}>
            <MaterialCommunityIcons name="close" size={18} color="#fff" />
          </TouchableOpacity>
        </Animated.View>
      )}

      <TouchableOpacity style={styles.fab} onPress={openCreate}>
        <MaterialCommunityIcons name="plus" size={22} color="#fff" />
        <Text style={styles.fabText}>Create Room</Text>
      </TouchableOpacity>

      <Modal
        transparent
        animationType="slide"
        visible={client.showCreateModal}
        onRequestClose={() => client.setShowCreateModal(false)}
      >
        <KeyboardAvoidingView behavior={sheetBehavior} style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHandle} />
            <Text style={styles.modalTitle}>Create Room</Text>
            <View style={styles.inputRow}>
              <MaterialCommunityIcons name="forum-outline" size={20} color={colors.accent} style={styles.inputIcon} />
              <TextInput
                style={styles.cardInput}
                placeholder="Room name"
                placeholderTextColor={colors.placeholder}
                value={createName}
                onChangeText={setCreateName}
                autoCapitalize="none"
              />
            </View>
            <View style={styles.inputRow}>
              <MaterialCommunityIcons name="lock-outline" size={20} color={colors.accent} style={styles.inputIcon} />
              <TextInput
                style={styles.cardInput}
                placeholder="Password (optional)"
                placeholderTextColor={colors.placeholder}
                value={createPassword}
                onChangeText={setCreatePassword}
                secureTextEntry
              />
            </View>
            <View style={styles.modalBtnRow}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => client.setShowCreateModal(false)}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.confirmBtn} onPress={() => client.createRoom(createName, createPassword)}>
                <Text style={styles.confirmBtnText}>Create</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal
        transparent
        animationType="fade"
        visible={client.showJoinModal}
        onRequestClose={() => client.setShowJoinModal(false)}
      >
        <KeyboardAvoidingView behavior={sheetBehavior} style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHandle} />
            <MaterialCommunityIcons name="lock" size={32} color={colors.accent} style={ui.iconCenter8} />
            <Text style={styles.modalTitle}>{selectedRoom?.name}</Text>
            <Text style={styles.modalSubtitle}>This room requires a password</Text>
            <View style={styles.inputRow}>
              <MaterialCommunityIcons name="key-outline" size={20} color={colors.accent} style={styles.inputIcon} />
              <TextInput
                style={styles.cardInput}
                placeholder="Enter password"
                placeholderTextColor={colors.placeholder}
                value={joinPassword}
                onChangeText={setJoinPassword}
                secureTextEntry
                autoFocus
              />
            </View>
            <View style={styles.modalBtnRow}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => client.setShowJoinModal(false)}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.confirmBtn} onPress={confirmJoin}>
                <Text style={styles.confirmBtnText}>Join</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}
