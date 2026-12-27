import type { CapacitorConfig } from '@capacitor/cli';

const isDebugBuild = process.env.CAPACITOR_ENV === 'debug';

const config: CapacitorConfig = {
  appId: 'com.hidiji.app',
  appName: 'Hidiji',
  webDir: 'dist',
  server: {
    // Allow local HTTP and WebSocket only for debug builds on Wi-Fi
    cleartext: isDebugBuild,
    androidScheme: isDebugBuild ? 'http' : 'https',
  },
  android: {
    allowMixedContent: isDebugBuild,
  },
};

export default config;
