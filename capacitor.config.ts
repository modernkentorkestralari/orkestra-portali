/**
 * Modern Kent Orkestrası — Android APK (Capacitor) Yapılandırması
 * Kullanım:
 *   npm install @capacitor/core @capacitor/cli @capacitor/android
 *   npm run build
 *   npx cap add android && npx cap sync android
 *   cd android && ./gradlew assembleDebug
 */
const config = {
  appId: 'com.modernkentorkestrasi.portal',
  appName: 'Modern Kent Orkestrası',
  webDir: 'dist',
  bundledWebRuntime: false,
  server: {
    androidScheme: 'https',
    cleartext: false,
  },
  android: {
    backgroundColor: '#06111B',
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1500,
      backgroundColor: '#06111B',
      showSpinner: false,
    },
  },
};

export default config;
