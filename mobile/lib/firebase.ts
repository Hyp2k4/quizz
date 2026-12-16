import { initializeApp, getApps, getApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import {
    GoogleAuthProvider,
    getAuth,
    initializeAuth,
    getReactNativePersistence,
} from "firebase/auth";
import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

const firebaseConfig = {
    apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY || "AIzaSyClMieBCg9yeqEx2moK2y45ZbchkKKXfG4",
    authDomain: "chat-app-c09ee.firebaseapp.com",
    projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID || "chat-app-c09ee",
    storageBucket: "chat-app-c09ee.firebasestorage.app",
    messagingSenderId: "910568253584",
    appId: "1:910568253584:web:fbf7f3529c0cf077b9d015",
};

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const db = getFirestore(app);

export const auth = (() => {
    if (Platform.OS === "web") {
        return getAuth(app);
    }
    try {
        return initializeAuth(app, {
            persistence: getReactNativePersistence(AsyncStorage),
        });
    } catch {
        return getAuth(app);
    }
})();

export const googleProvider = new GoogleAuthProvider();
export const GOOGLE_AUTH_CONFIG = {
    webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || "",
    iosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID || "",
    androidClientId: process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID || "",
};
export const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || "http://localhost:3000";
