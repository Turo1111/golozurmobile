// Extends the default Expo webpack config so the web bundle can resolve PermissionsAndroid,
// which react-native-web 0.19 no longer exports but Android-only modules still import.
//
// babel-plugin-react-native-web rewrites `import { X } from 'react-native'` into a direct
// require of `react-native-web/dist/exports/X`, so a resolve.alias key does not catch it.
// NormalModuleReplacementPlugin matches the request itself.
// @expo/webpack-config exports the function itself (module.exports = default).
const createWebpackConfigAsync = require('@expo/webpack-config');
const webpack = require('webpack');

module.exports = async function (env, argv) {
  const config = await createWebpackConfigAsync(env, argv);
  const shim = require.resolve('./shims/PermissionsAndroid.js');

  config.plugins = config.plugins || [];
  config.plugins.push(
    new webpack.NormalModuleReplacementPlugin(
      /react-native-web[\\/]dist[\\/]exports[\\/]PermissionsAndroid$/,
      shim
    )
  );

  return config;
};
