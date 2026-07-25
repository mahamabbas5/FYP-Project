import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";

export const firebaseConfig = {
  apiKey: "AIzaSyDgeIQ7NVMLcA1BGYdxKCyUYre24XhN5_w",
  authDomain: "fitcheck-64753.firebaseapp.com",
  projectId: "fitcheck-64753",
  storageBucket: "fitcheck-64753.firebasestorage.app",
  messagingSenderId: "299090337663",
  appId: "1:299090337663:web:e8b7779ff466b35041444a"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);