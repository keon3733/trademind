import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.trademind.app', // internal id; change it before publishing to the Play Store (it can never change afterwards)
  appName: 'Trade Doctor',
  webDir: 'dist',
  server: { androidScheme: 'https' },
  android: { allowMixedContent: false },
};

export default config;
