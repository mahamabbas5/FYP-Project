// Single place for every service address used by the mobile / web app.
//
// Emulator or Expo-web on the SAME PC as the servers  -> defaults below just work.
// Real phone (Expo Go)  -> set EXPO_PUBLIC_HOST to your PC's LAN IP in app/mobile/.env, e.g.
//     EXPO_PUBLIC_HOST=192.168.1.25
// (find it with `ipconfig` on Windows; phone and PC must be on the same Wi-Fi).
// Android emulator can use EXPO_PUBLIC_HOST=10.0.2.2.
const HOST = process.env.EXPO_PUBLIC_HOST || 'localhost';

export const API_URL = process.env.EXPO_PUBLIC_API_URL || `http://${HOST}:5000`;        // Node backend
export const ML_API_URL = process.env.EXPO_PUBLIC_ML_URL || `http://${HOST}:8000`;      // ML service (body scan)
export const GLAMBOT_URL = process.env.EXPO_PUBLIC_GLAMBOT_URL || `http://${HOST}:8001`; // Module 4 Glam Bot
