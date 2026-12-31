import React, { forwardRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Feather from 'react-native-vector-icons/Feather';
import FormField from './FormField';
import { colors, control, fonts, radius, spacing } from '../../theme/tokens';
import { sanitizeDecimal, sanitizeInteger } from '../../utils/inputFormat';

const VARIANT_DEFAULTS = {
  text: { keyboardType: 'default' },
  numeric: { keyboardType: 'numeric' },
  currency: { keyboardType: 'decimal-pad' },
  password: { secureTextEntry: true, autoCapitalize: 'none', autoCorrect: false },
  multiline: { multiline: true },
  search: {
    keyboardType: 'default',
    autoCapitalize: 'none',
    autoCorrect: false,
    returnKeyType: 'search',
  },
};

/**
 * Base text input. Variants: text | numeric | currency | password | multiline | search.
 * Currency and numeric variants sanitize what the user types before calling onChangeText.
 */
const TextField = forwardRef(function TextField(
  {
    label,
    required = false,
    helper,
    error,
    value = '',
    onChangeText,
    variant = 'text',
    prefix,
    placeholder,
    disabled = false,
    editable = true,
    secureTextEntry,
    keyboardType,
    autoCapitalize,
    autoCorrect,
    returnKeyType,
    onSubmitEditing,
    multiline,
    maxLength,
    onFocus,
    onBlur,
    style,
    inputStyle,
    accessibilityLabel,
    testID,
    autoFocus = false,
    ...rest
  },
  ref
) {
  const [focused, setFocused] = useState(false);
  const [passwordVisible, setPasswordVisible] = useState(false);

  const variantDefaults = VARIANT_DEFAULTS[variant] || VARIANT_DEFAULTS.text;
  const isNumeric = variant === 'numeric';
  const isCurrency = variant === 'currency';
  const isPassword = variant === 'password';
  const isMultiline = multiline ?? variant === 'multiline';
  const locked = disabled || !editable;
  const effectivePrefix = prefix ?? (isCurrency ? '$' : undefined);
  const hasError = typeof error === 'string' && error.trim() !== '';

  const handleChangeText = (text) => {
    let next = text;
    if (isNumeric) next = sanitizeInteger(text);
    if (isCurrency) next = sanitizeDecimal(text);
    if (onChangeText) onChangeText(next);
  };

  const boxStateStyle = hasError
    ? styles.boxError
    : focused
      ? styles.boxFocused
      : null;

  return (
    <FormField label={label} required={required} helper={helper} error={error} style={style}>
      <View
        style={[
          styles.box,
          isMultiline && styles.boxMultiline,
          boxStateStyle,
          locked && styles.boxDisabled,
        ]}
      >
        {effectivePrefix ? (
          <Text style={[styles.prefix, locked && styles.textDisabled]}>{effectivePrefix}</Text>
        ) : null}

        <TextInput
          ref={ref}
          style={[styles.input, isMultiline && styles.inputMultiline, locked && styles.textDisabled, inputStyle]}
          value={value}
          onChangeText={handleChangeText}
          placeholder={placeholder}
          placeholderTextColor={colors.inkMuted}
          editable={!locked}
          onFocus={(event) => {
            setFocused(true);
            if (onFocus) onFocus(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            if (onBlur) onBlur(event);
          }}
          accessibilityLabel={accessibilityLabel || label}
          accessibilityState={{ disabled: locked }}
          testID={testID}
          autoFocus={autoFocus}
          maxLength={maxLength}
          keyboardType={keyboardType ?? variantDefaults.keyboardType}
          autoCapitalize={autoCapitalize ?? variantDefaults.autoCapitalize}
          autoCorrect={autoCorrect ?? variantDefaults.autoCorrect}
          returnKeyType={returnKeyType ?? (isMultiline ? 'default' : undefined)}
          onSubmitEditing={onSubmitEditing}
          secureTextEntry={isPassword ? !passwordVisible : Boolean(secureTextEntry)}
          multiline={isMultiline}
          textAlignVertical={isMultiline ? 'top' : undefined}
          blurOnSubmit={isMultiline ? false : undefined}
          {...rest}
        />

        {isPassword ? (
          <Pressable
            onPress={() => setPasswordVisible((visible) => !visible)}
            style={styles.adornmentButton}
            hitSlop={4}
            accessibilityRole="button"
            accessibilityLabel={passwordVisible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
          >
            <Feather
              name={passwordVisible ? 'eye-off' : 'eye'}
              size={18}
              color={colors.inkMuted}
            />
          </Pressable>
        ) : null}
      </View>
    </FormField>
  );
});

export default TextField;

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: control.inputHeight,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    paddingHorizontal: 14,
  },
  boxMultiline: {
    alignItems: 'flex-start',
    minHeight: 112,
    paddingVertical: spacing.xs,
  },
  boxFocused: {
    borderWidth: 2,
    borderColor: colors.primary,
    paddingHorizontal: 13,
  },
  boxError: {
    borderWidth: 2,
    borderColor: colors.danger,
    paddingHorizontal: 13,
  },
  boxDisabled: {
    backgroundColor: colors.surfaceMuted,
    borderColor: colors.borderSoft,
  },
  prefix: {
    fontFamily: fonts.bold,
    fontSize: 16,
    color: colors.inkMuted,
    marginRight: spacing.sm,
  },
  input: {
    flex: 1,
    minHeight: control.inputHeight - 2,
    paddingVertical: spacing.sm,
    fontFamily: fonts.regular,
    fontSize: 16,
    color: colors.ink,
  },
  inputMultiline: {
    minHeight: 104,
    paddingTop: spacing.sm + 2,
    paddingBottom: spacing.sm,
  },
  textDisabled: {
    color: colors.inkMuted,
  },
  adornmentButton: {
    width: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -spacing.sm,
  },
});
