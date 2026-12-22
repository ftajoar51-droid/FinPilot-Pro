# FinPilot AI - Mobile App Guide (Android & iOS)

FinPilot AI can be packaged as a native mobile application (Android APK / iOS App) using **Capacitor** by Ionic, or installed directly as a Progressive Web App (PWA).

---

## Method 1: Building Native Android APK (using Capacitor)

### Prerequisites
1. Node.js (v18+) installed on your computer.
2. Android Studio installed (with Android SDK and Android Build Tools).
3. Java Development Kit (JDK 17+).

### Step-by-Step Instructions

1. **Install Dependencies & Build Web Assets:**
   ```powershell
   npm install
   npm run build
   ```
   *(Ensure `output: 'export'` is set in `next.config.mjs` for static site export).*

2. **Initialize Capacitor & Add Android Platform:**
   ```powershell
   npx @capacitor/cli init
   npx cap add android
   ```

3. **Sync Web Assets to Android Project:**
   ```powershell
   npx cap sync android
   ```

4. **Open in Android Studio:**
   ```powershell
   npx cap open android
   ```

5. **Generate APK or Bundle:**
   - In Android Studio, go to **Build > Build Bundle(s) / APK(s) > Build APK(s)**.
   - Once built, Android Studio will provide a notification with a link to the compiled `.apk` file (`android/app/build/outputs/apk/debug/app-debug.apk`).
   - Copy this APK to your Android mobile phone and install it!

---

## Method 2: Progressive Web App (PWA) - Instant Mobile Installation

No app store required! Users can install FinPilot AI directly from their mobile browser:

1. Open your hosted FinPilot AI URL in **Google Chrome** (Android) or **Safari** (iOS).
2. Tap the browser menu (three dots).
3. Select **"Add to Home Screen"** or **"Install App"**.
4. FinPilot AI will appear on your phone's home screen just like a native mobile app with offline caching and full screen experience.

---

## Method 3: Voice Recognition & AI Speech on Mobile

The voice recognition module (`lib/speech-service.ts`) uses the Web Speech API and MediaRecorder, which works natively inside Chrome on Android and Safari on iOS. For deeper native speech-to-text integration, the Capacitor Speech Recognition plugin can be added:
```powershell
npm install @capacitor-community/speech-recognition
npx cap sync
```
