import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Feather from 'react-native-vector-icons/Feather';
import { colors, spacing, typography } from '../../theme/tokens';

/**
 * Wraps a control with its persistent label, required marker, helper text or
 * inline error. Every field in the form system goes through this component.
 */
export default function FormField({ label, required = false, helper, error, children, style }) {
  const hasError = typeof error === 'string' && error.trim() !== '';

  return (
    <View style={[styles.container, style]}>
      {label ? (
        <Text style={styles.label}>
          {label}
          {required ? <Text style={styles.required}> *</Text> : null}
        </Text>
      ) : null}

      {children}

      {hasError ? (
        <View
          style={styles.messageRow}
          accessibilityLiveRegion="polite"
          accessibilityRole="alert"
        >
          <Feather name="alert-circle" size={14} color={colors.danger} style={styles.messageIcon} />
          <Text style={styles.error}>{error}</Text>
        </View>
      ) : helper ? (
        <Text style={styles.helper}>{helper}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: spacing.lg,
  },
  label: {
    ...typography.label,
    marginBottom: spacing.xs + 2,
  },
  required: {
    color: colors.danger,
  },
  messageRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginTop: spacing.xs + 2,
  },
  messageIcon: {
    marginTop: 2,
    marginRight: spacing.xs + 2,
  },
  error: {
    ...typography.helper,
    color: colors.danger,
    flex: 1,
  },
  helper: {
    ...typography.helper,
    marginTop: spacing.xs + 2,
  },
});
