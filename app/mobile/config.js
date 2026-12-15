// Central service URLs for Expo web, emulator, and a real phone.
const HOST = process.env.EXPO_PUBLIC_HOST || 'localhost';
export const API_URL = process.env.EXPO_PUBLIC_API_URL || `http://${HOST}:5000`;
export const ML_API_URL = process.env.EXPO_PUBLIC_ML_URL || `http://${HOST}:8000`;
export const GLAMBOT_URL = process.env.EXPO_PUBLIC_GLAMBOT_URL || `http://${HOST}:8001`;
