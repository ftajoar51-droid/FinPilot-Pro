import { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.finpilot.ai',
  appName: 'FinPilot AI',
  webDir: 'out',
  server: {
    androidScheme: 'https'
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 2000,
      backgroundColor: "#0B1020",
      showSpinner: true,
      spinnerColor: "#7B3FE4"
    },
    语音: {}
  }
};

export default config;
