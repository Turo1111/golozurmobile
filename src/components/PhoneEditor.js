import React from 'react'
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native'
import Icon from 'react-native-vector-icons/Feather'
import { normalizeArgentineMobile } from '../utils/phone'
import { colors, control, fonts, radius, spacing, typography } from '../theme/tokens'

/**
 * Editor de teléfonos con selector de "Activo WhatsApp" (F1-D2 / F1-D3).
 * Presentacional: el estado vive en `useClientPhones`.
 */
export default function PhoneEditor ({
  telefonos = [],
  telefonoActivo = null,
  telefonoInput = '',
  error = '',
  label = 'Teléfonos',
  onChangeInput,
  onAdd,
  onRemove,
  onSelect
}) {
  return (
    <View style={styles.fieldContainer}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <View style={styles.telefonoContainer}>
        <TextInput
          style={styles.telefonoInput}
          value={telefonoInput}
          onChangeText={onChangeInput}
          placeholder="Ej. 3816041154"
          placeholderTextColor={colors.inkMuted}
          keyboardType="phone-pad"
          onSubmitEditing={onAdd}
          returnKeyType="done"
        />
        <TouchableOpacity style={styles.addButton} onPress={onAdd} accessibilityRole="button" accessibilityLabel="Agregar teléfono">
          <Icon name="plus" size={20} color={colors.onPrimary} />
        </TouchableOpacity>
      </View>

      {error !== '' && <Text style={styles.errorText}>{error}</Text>}

      {telefonos.length === 0 && (
        <Text style={styles.helperText}>Sin teléfonos cargados. Escribí uno y tocá Guardar: se agrega solo.</Text>
      )}

      {telefonos.map((telefono, index) => {
        const normalized = normalizeArgentineMobile(telefono)
        const display = normalized.ok ? normalized.value : String(telefono)
        const isActive = normalized.ok && normalized.value === telefonoActivo

        return (
          <View key={`${telefono}-${index}`} style={[styles.telefonoItem, isActive && styles.telefonoItemActive]}>
            <TouchableOpacity
              style={styles.telefonoSelect}
              onPress={() => onSelect(telefono)}
              accessibilityRole="radio"
              accessibilityState={{ selected: isActive }}
              accessibilityLabel={`Marcar ${display} como activo para WhatsApp`}
            >
              <Icon
                name={isActive ? 'check-circle' : 'circle'}
                size={18}
                color={isActive ? colors.success : colors.inkMuted}
              />
              <View style={styles.telefonoInfo}>
                <Text style={[styles.telefonoText, isActive && styles.telefonoActivoText]}>{display}</Text>
                {isActive && <Text style={styles.activoBadge}>Activo WhatsApp</Text>}
              </View>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => onRemove(index)}
              style={styles.removeButtonContainer}
              accessibilityRole="button"
              accessibilityLabel={`Eliminar ${display}`}
            >
              <Icon name="trash-2" size={16} color={colors.danger} />
            </TouchableOpacity>
          </View>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  fieldContainer: {
    marginBottom: spacing.lg
  },
  fieldLabel: {
    ...typography.label,
    marginBottom: spacing.xs + 2
  },
  telefonoContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm
  },
  telefonoInput: {
    flex: 1,
    minHeight: control.minHeight,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: spacing.sm,
    fontFamily: fonts.regular,
    fontSize: 16,
    color: colors.ink,
    backgroundColor: colors.surface
  },
  addButton: {
    backgroundColor: colors.primary,
    width: control.minHeight,
    height: control.minHeight,
    borderRadius: radius.md,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 2
  },
  errorText: {
    ...typography.helper,
    color: colors.danger,
    marginTop: 6
  },
  helperText: {
    ...typography.helper,
    marginTop: spacing.sm
  },
  telefonoItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceMuted,
    paddingVertical: spacing.sm,
    paddingHorizontal: 10,
    borderRadius: radius.sm,
    marginTop: spacing.sm,
    borderWidth: 1,
    borderColor: colors.borderSoft
  },
  telefonoItemActive: {
    borderColor: colors.success,
    backgroundColor: colors.successSoft
  },
  telefonoSelect: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 2
  },
  telefonoInfo: {
    marginLeft: spacing.sm,
    flex: 1
  },
  telefonoText: {
    fontSize: 14,
    color: colors.inkSecondary
  },
  telefonoActivoText: {
    color: colors.success,
    fontFamily: fonts.bold
  },
  activoBadge: {
    fontSize: 13,
    fontFamily: fonts.bold,
    color: colors.success,
    marginTop: 2
  },
  removeButtonContainer: {
    padding: 6
  }
})
