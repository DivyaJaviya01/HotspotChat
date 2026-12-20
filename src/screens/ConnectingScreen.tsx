import React from 'react';
import { ActivityIndicator, StatusBar, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { colors, styles, ui } from '../theme/styles';

export function ConnectingScreen({ status }: { status: string }) {
  return (
    <SafeAreaView style={styles.bg}>
      <StatusBar barStyle="light-content" backgroundColor={colors.bg} />
      <View style={styles.centerFill}>
        <MaterialCommunityIcons name="wifi-strength-2" size={56} color={colors.accent} />
        <ActivityIndicator size="large" color={colors.accent} style={ui.mt24} />
        <Text style={styles.connectingText}>{status}</Text>
      </View>
    </SafeAreaView>
  );
}
