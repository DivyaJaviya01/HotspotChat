import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { colors, styles, ui } from '../theme/styles';

interface Action {
  icon: string;
  onPress: () => void;
  /** 'neutral' renders a grey icon button; default is red (leave / delete). */
  tone?: 'danger' | 'neutral';
}

interface Props {
  icon: string;
  title: string;
  /** Shown as a badge when this device is hosting the chat server. */
  hostIp?: string;
  actions: Action[];
}

export function TopBar({ icon, title, hostIp, actions }: Props) {
  return (
    <View style={styles.topBar}>
      <View style={styles.topBarLeft}>
        <MaterialCommunityIcons name={icon} size={22} color={colors.accent} />
        <Text style={styles.topBarTitle}>{title}</Text>
      </View>
      <View style={styles.topBarMiddle}>
        {!!hostIp && (
          <View style={styles.hostBadge}>
            <MaterialCommunityIcons name="server-network" size={12} color={colors.online} style={ui.mr6} />
            <Text style={styles.hostBadgeText}>{hostIp}</Text>
          </View>
        )}
      </View>
      <View style={styles.topBarRight}>
        {actions.map((a) => (
          <TouchableOpacity
            key={a.icon}
            style={a.tone === 'neutral' ? [styles.exitBtn, styles.iconBtnNeutral] : styles.exitBtn}
            onPress={a.onPress}
          >
            <MaterialCommunityIcons name={a.icon} size={18} color={a.tone === 'neutral' ? colors.muted : colors.danger} />
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}
