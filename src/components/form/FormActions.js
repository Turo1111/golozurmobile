import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import Feather from 'react-native-vector-icons/Feather';
import { colors, control, fonts, radius, spacing } from '../../theme/tokens';

/**
 * Form footer with a secondary and a primary action. Both keep a 48 dp target
 * and expose disabled/busy state to accessibility services.
 */
export default function FormActions({
  onCancel,
  cancelLabel = 'Cancelar',
  onSubmit,
  submitLabel = 'Guardar',
  submitIcon = 'save',
  saving = false,
  savingLabel = 'Guardando…',
  disabled = false,
  style,
}) {
  const submitDisabled = disabled || saving;

  return (
    <View style={[styles.row, style]}>
      {onCancel ? (
        <Pressable
          onPress={onCancel}
          disabled={saving}
          style={({ pressed }) => [
            styles.button,
            styles.secondary,
            pressed && styles.pressed,
          ]}
          accessibilityRole="button"
          accessibilityLabel={cancelLabel}
          accessibilityState={{ disabled: saving }}
        >
          <Feather name="x" size={18} color={colors.inkSecondary} />
          <Text style={styles.secondaryText}>{cancelLabel}</Text>
        </Pressable>
      ) : null}

      <Pressable
        onPress={onSubmit}
        disabled={submitDisabled}
        style={({ pressed }) => [
          styles.button,
          styles.primary,
          pressed && !submitDisabled && styles.primaryPressed,
          submitDisabled && styles.primaryDisabled,
        ]}
        accessibilityRole="button"
        accessibilityLabel={submitLabel}
        accessibilityState={{ disabled: submitDisabled, busy: saving }}
      >
        {saving ? (
          <ActivityIndicator size="small" color={colors.onPrimary} />
        ) : (
          <Feather name={submitIcon} size={18} color={colors.onPrimary} />
        )}
        <Text style={styles.primaryText}>{saving ? savingLabel : submitLabel}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  button: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    minHeight: control.minHeight,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
  },
  secondary: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  pressed: {
    opacity: 0.8,
  },
  secondaryText: {
    fontFamily: fonts.bold,
    fontSize: 15,
    color: colors.inkSecondary,
  },
  primary: {
    backgroundColor: colors.primary,
  },
  primaryPressed: {
    backgroundColor: colors.primaryPressed,
  },
  primaryDisabled: {
    backgroundColor: colors.primaryDisabled,
  },
  primaryText: {
    fontFamily: fonts.bold,
    fontSize: 15,
    color: colors.onPrimary,
  },
});
