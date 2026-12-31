// Design tokens for the form system (see docs/ticket-mejora-inputs-formularios.md).
// Contrast values were checked against WCAG 2.1: text >= 4.5:1, controls >= 3:1.

export const colors = {
  bg: '#F5F5F5',
  surface: '#FFFFFF',
  surfaceMuted: '#F1F5F9',
  ink: '#0F172A',
  inkSecondary: '#334155',
  inkMuted: '#64748B',
  border: '#7C8AA0',
  borderSoft: '#E2E8F0',
  primary: '#2366CB',
  primaryPressed: '#1D4ED8',
  primarySoft: '#EFF6FF',
  onPrimary: '#FFFFFF',
  danger: '#B91C1C',
  dangerSoft: '#FEF2F2',
  success: '#047857',
  successSoft: '#ECFDF5',
  warning: '#B45309',
  warningSoft: '#FFFBEB',
  scrim: 'rgba(15, 23, 42, 0.45)',
  primaryDisabled: '#A9B8D4',
};

export const fonts = {
  regular: 'Cairo-Regular',
  bold: 'Cairo-Bold',
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
};

export const radius = {
  sm: 8,
  md: 12,
  lg: 20,
  full: 999,
};

export const control = {
  minHeight: 48,
  inputHeight: 52,
  hitSlop: 8,
};

export const typography = {
  input: { fontFamily: fonts.regular, fontSize: 16, color: colors.ink },
  label: { fontFamily: fonts.bold, fontSize: 14, color: colors.inkSecondary },
  helper: { fontFamily: fonts.regular, fontSize: 13, color: colors.inkMuted },
  sectionTitle: { fontFamily: fonts.bold, fontSize: 16, color: colors.inkSecondary },
  sectionSubtitle: { fontFamily: fonts.regular, fontSize: 13, color: colors.inkMuted },
};
