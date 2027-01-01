import { Pressable, StyleSheet, Text, View } from 'react-native'
import React from 'react'
import SearchField from './form/SearchField'
import { colors, control, fonts, spacing } from '../theme/tokens'

export default function Search({ placeholder, width, searchInput, handleOpenFilter }) {
  const { value, onChangeText, placeholder: inputPlaceholder, accessibilityLabel } = searchInput || {}

  return (
    <View style={styles.container}>
      <SearchField
        value={value ?? ''}
        onChangeText={onChangeText}
        placeholder={placeholder ?? inputPlaceholder}
        accessibilityLabel={accessibilityLabel}
        style={width ? { width } : styles.field}
      />
      {
        handleOpenFilter &&
        <Pressable
          style={styles.filterButton}
          onPress={handleOpenFilter}
          hitSlop={control.hitSlop}
          accessibilityRole="button"
        >
          <Text style={styles.filterText}>FILTROS</Text>
        </Pressable>
      }
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    marginTop: 15,
    paddingHorizontal: 15,
    flexDirection: 'row',
    alignItems: 'center',
  },
  field: {
    flex: 1,
  },
  filterButton: {
    marginLeft: spacing.sm,
    paddingVertical: spacing.xs,
  },
  filterText: {
    fontSize: 16,
    fontFamily: fonts.bold,
    color: colors.inkMuted,
  },
})
