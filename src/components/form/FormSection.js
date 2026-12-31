import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, typography } from '../../theme/tokens';

/**
 * Single section card for forms. Replaces the per-screen copies with colored
 * icon chips and divergent shadows.
 */
export default function FormSection({ title, subtitle, children, style }) {
  return (
    <View style={[styles.card, style]}>
      {title ? (
        <View style={styles.header}>
          <Text style={styles.title} accessibilityRole="header">
            {title}
          </Text>
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        </View>
      ) : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg - 4,
    padding: spacing.lg + 2,
    marginBottom: spacing.lg,
    elevation: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 3,
  },
  header: {
    marginBottom: spacing.lg,
  },
  title: {
    ...typography.sectionTitle,
  },
  subtitle: {
    ...typography.sectionSubtitle,
    marginTop: spacing.xs / 2,
  },
});
