import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Linking,
  Modal,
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
import { colors, styles, ui } from '../theme/styles';
import { shareApp } from '../share';

const SOCIAL = [
  { icon: 'github', url: 'https://github.com/DivyaJaviya01' },
  { icon: 'instagram', url: 'https://www.instagram.com/_divya_javiya_?igsh=bmhtdHZvdjNkejFn' },
  {
    icon: 'linkedin',
    url: 'https://www.linkedin.com/in/divya-javiya-b22b6b3a6?utm_source=share_via&utm_content=profile&utm_medium=member_android',
  },
];

const HOW_TO = [
  'Connect all devices to the same Wi-Fi network, OR turn on Mobile Hotspot on one device (the host) and connect the others to it.',
  'Enter a username and tap "Scan Network". The first device becomes the host automatically.',
  'The host starts in the "General" room — everyone else just taps it in the Lobby.',
  'Tap the share icon in a room to send a friend the download link and invite steps.',
];

interface Props {
  username: string;
  onUsernameChange: (value: string) => void;
  onStart: () => void;
}

export function SetupScreen({ username, onUsernameChange, onStart }: Props) {
  const [showInfo, setShowInfo] = useState(false);
  const canStart = !!username.trim();

  return (
    <SafeAreaView style={styles.bg}>
      <StatusBar barStyle="light-content" backgroundColor={colors.bg} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.flex}>
        <View style={styles.setupContainer}>
          <View style={styles.heroSection}>
            <Text style={styles.appTagLine}>OFFLINE · LOCAL · INSTANT</Text>
            <View style={styles.appNameRow}>
              <Text style={styles.appName}>Hotspot</Text>
              <Text style={styles.appNameAccent}>Chat</Text>
            </View>
            <View style={styles.heroDivider} />
          </View>

          <View style={styles.card}>
            <View style={styles.inputRow}>
              <MaterialCommunityIcons name="account-circle-outline" size={20} color={colors.accent} style={styles.inputIcon} />
              <TextInput
                style={styles.cardInput}
                placeholder="Enter your username"
                placeholderTextColor={colors.placeholder}
                value={username}
                onChangeText={onUsernameChange}
                autoCapitalize="none"
              />
            </View>
            <TouchableOpacity
              style={[styles.primaryBtn, !canStart && styles.primaryBtnDisabled]}
              onPress={onStart}
              disabled={!canStart}
            >
              <MaterialCommunityIcons name="wifi" size={18} color="#fff" style={ui.mr8} />
              <Text style={styles.primaryBtnText}>Scan Network</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.cancelBtn, ui.shareBtn]} onPress={shareApp} activeOpacity={0.7}>
              <MaterialCommunityIcons name="share-variant-outline" size={16} color={colors.muted} />
              <Text style={styles.cancelBtnText}>Share app with a friend</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.footerRow}>
            <Text style={styles.devLabel}>Made by Divya</Text>
            <View style={styles.socialRow}>
              {SOCIAL.map((s) => (
                <View key={s.icon} style={ui.relative}>
                  {s.icon === 'linkedin' && (
                    <TouchableOpacity style={styles.infoSocialBtn} onPress={() => setShowInfo(true)} activeOpacity={0.7}>
                      <MaterialCommunityIcons name="information-variant" size={18} color={colors.muted} />
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity style={styles.socialBtn} onPress={() => Linking.openURL(s.url)}>
                    <MaterialCommunityIcons name={s.icon} size={18} color={colors.muted} />
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          </View>
        </View>

        <Modal transparent animationType="fade" visible={showInfo} onRequestClose={() => setShowInfo(false)}>
          <View style={styles.modalOverlay}>
            <View style={styles.modalSheet}>
              <View style={styles.modalHandle} />
              <MaterialCommunityIcons name="wifi-strength-4" size={32} color={colors.accent} style={ui.iconCenter12} />
              <Text style={styles.modalTitle}>About HotspotChat</Text>
              <Text style={styles.modalSubtitle}>Offline Local Communication</Text>

              <ScrollView style={styles.infoScroll} showsVerticalScrollIndicator={false}>
                <Text style={styles.infoSectionTitle}>What is this app?</Text>
                <Text style={styles.infoText}>
                  HotspotChat lets you chat offline with nearby devices without any internet connection. It creates a
                  local server on one device, and other devices connect to it automatically.
                </Text>
                <Text style={styles.infoSectionTitle}>How to use:</Text>
                {HOW_TO.map((step, i) => (
                  <View key={i} style={styles.stepRow}>
                    <View style={styles.stepNumber}>
                      <Text style={styles.stepNumberText}>{i + 1}</Text>
                    </View>
                    <Text style={styles.stepText}>{step}</Text>
                  </View>
                ))}
              </ScrollView>

              <TouchableOpacity style={[styles.confirmBtn, ui.fullWidthBtn]} onPress={() => setShowInfo(false)}>
                <Text style={styles.confirmBtnText}>Got it!</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
