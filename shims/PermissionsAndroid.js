// Web shim for PermissionsAndroid, which react-native-web 0.19 no longer exports.
// It is only reached by Android-only code paths (MXW01 Bluetooth printing and
// react-native-share), so on web every permission is simply reported as granted and the
// Android-only flows keep failing on their own Platform checks.
const PermissionsAndroid = {
  PERMISSIONS: {},
  RESULTS: { GRANTED: 'granted', DENIED: 'denied', NEVER_ASK_AGAIN: 'never_ask_again' },
  check: async () => true,
  request: async () => 'granted',
  requestMultiple: async () => ({})
};

export default PermissionsAndroid;
