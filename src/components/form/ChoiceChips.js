import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Feather from 'react-native-vector-icons/Feather';
import { colors, control, fonts, radius, spacing } from '../../theme/tokens';

/**
 * Single or multiple choice chips. Rows wrap and every chip keeps a 48 dp
 * touch target and its accessibility role/state.
 */
export default function ChoiceChips({
  options = [],
  value,
  onChange,
  multiple = false,
  style,
}) {
  const isSelected = (optionValue) =>
    multiple
      ? Array.isArray(value) && value.includes(optionValue)
      : value === optionValue;

  const toggle = (optionValue) => {
    if (!onChange) return;
    if (multiple) {
      const current = Array.isArray(value) ? value : [];
      onChange(
        current.includes(optionValue)
          ? current.filter((item) => item !== optionValue)
          : [...current, optionValue]
      );
      return;
    }
    onChange(optionValue);
  };

  return (
    <View style={[styles.row, style]}>
      {options.map((option) => {
        const selected = isSelected(option.value);
        return (
          <Pressable
            key={String(option.value)}
            onPress={() => toggle(option.value)}
            style={({ pressed }) => [
              styles.chip,
              selected && styles.chipSelected,
              pressed && styles.chipPressed,
            ]}
            accessibilityRole={multiple ? 'checkbox' : 'radio'}
            accessibilityState={multiple ? { checked: selected } : { selected }}
            accessibilityLabel={option.label}
          >
            {selected ? (
              <Feather
                name="check"
                size={15}
                color={colors.primary}
                style={styles.chipIcon}
              />
            ) : null}
            <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: control.minHeight,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  chipPressed: {
    opacity: 0.75,
  },
  chipIcon: {
    marginRight: spacing.xs + 2,
  },
  chipText: {
    fontFamily: fonts.regular,
    fontSize: 15,
    color: colors.inkSecondary,
  },
  chipTextSelected: {
    fontFamily: fonts.bold,
    color: colors.primary,
  },
});
