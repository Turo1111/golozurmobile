import React from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import Feather from 'react-native-vector-icons/Feather';
import { colors, control, radius, spacing } from '../../theme/tokens';

/**
 * Compact search input used by list filters and by the catalog sheet.
 */
export default function SearchField({
  value = '',
  onChangeText,
  placeholder = 'Buscar…',
  onClear,
  style,
  accessibilityLabel,
  autoFocus = false,
}) {
  const clear = () => {
    if (onClear) onClear();
    else if (onChangeText) onChangeText('');
  };

  return (
    <View style={[styles.box, style]}>
      <Feather name="search" size={18} color={colors.inkMuted} />
      <TextInput
        style={styles.input}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.inkMuted}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        accessibilityLabel={accessibilityLabel || placeholder}
        autoFocus={autoFocus}
      />
      {value !== '' ? (
        <Pressable
          onPress={clear}
          style={styles.clear}
          hitSlop={control.hitSlop}
          accessibilityRole="button"
          accessibilityLabel="Limpiar búsqueda"
        >
          <Feather name="x" size={16} color={colors.inkMuted} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: control.minHeight,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
  },
  input: {
    flex: 1,
    minHeight: control.minHeight - 2,
    marginLeft: spacing.sm,
    paddingVertical: spacing.sm,
    fontSize: 16,
    color: colors.ink,
  },
  clear: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -spacing.xs,
  },
});
