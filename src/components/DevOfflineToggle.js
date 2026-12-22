import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { isDevOffline, subscribeDevOffline, toggleDevOffline } from '../utils/devOffline';

// Floating dev-only switch to simulate no internet without stopping the API or Wi-Fi.
// It is not rendered in production builds (__DEV__ is false).
export default function DevOfflineToggle() {
  const [offline, setOffline] = useState(isDevOffline());

  useEffect(() => subscribeDevOffline(setOffline), []);

  if (!__DEV__) return null;

  return (
    <View style={styles.wrapper}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={offline ? 'DEV: desactivar modo sin conexión' : 'DEV: simular sin conexión'}
        onPress={() => toggleDevOffline()}
        style={[styles.button, offline ? styles.buttonOffline : styles.buttonOnline]}
      >
        <Icon name={offline ? 'wifi-off' : 'wifi'} size={16} color="#fff" />
        <Text style={styles.label}>
          {offline ? 'DEV · Sin conexión' : 'DEV · Simular offline'}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    right: 12,
    bottom: 120,
    zIndex: 9999,
    elevation: 10,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  buttonOnline: { backgroundColor: 'rgba(31, 41, 55, 0.88)' },
  buttonOffline: { backgroundColor: '#b42318' },
  label: { color: '#fff', fontSize: 12, fontWeight: '700' },
});
