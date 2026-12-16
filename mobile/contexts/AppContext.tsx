import React, { createContext, useContext, useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
    User,
    GoogleAuthProvider,
    onAuthStateChanged,
    signInWithCredential,
    signInWithEmailAndPassword,
    signInWithPopup,
    createUserWithEmailAndPassword,
    signOut,
    updateProfile,
} from "firebase/auth";
import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { auth, db, googleProvider } from "../lib/firebase";
import { getThemeTokens, ThemeId, ThemeTokens } from "../lib/themes";

export type Language = "vi" | "en";

export interface UserProfile {
    uid: string;
    email: string;
    displayName: string;
    photoURL?: string;
    role: "user" | "vip" | "svip" | "admin";
    snowyCoins?: number;
    membershipTier?: "vip" | "svip";
    membershipExpiresAt?: unknown;
}

interface AppContextValue {
    user: User | null;
    profile: UserProfile | null;
    isAdmin: boolean;
    authLoading: boolean;
    guestName: string;
    setGuestName: (name: string) => Promise<void>;
    loginEmail: (email: string, pass: string) => Promise<void>;
    registerEmail: (email: string, pass: string, name: string) => Promise<void>;
    loginGoogleWithIdToken: (idToken: string) => Promise<void>;
    loginGoogleWeb: () => Promise<void>;
    logout: () => Promise<void>;
    refreshProfile: () => Promise<void>;
    themeId: ThemeId;
    setThemeId: (id: ThemeId) => Promise<void>;
    isDark: boolean;
    toggleDark: () => Promise<void>;
    tokens: ThemeTokens;
    language: Language;
    setLanguage: (lang: Language) => Promise<void>;
    tr: (vi: string, en: string) => string;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
    const [user, setUser] = useState<User | null>(null);
    const [profile, setProfile] = useState<UserProfile | null>(null);
    const [authLoading, setAuthLoading] = useState(true);
    const [guestName, setGuestNameState] = useState("");
    const [themeId, setThemeIdState] = useState<ThemeId>("lustio");
    const [isDark, setIsDarkState] = useState(false);
    const [language, setLanguageState] = useState<Language>("vi");

    useEffect(() => {
        Promise.all([
            AsyncStorage.getItem("mq_theme_id"),
            AsyncStorage.getItem("mq_is_dark"),
            AsyncStorage.getItem("mq_lang"),
            AsyncStorage.getItem("mq_guest_name"),
        ]).then(([savedTheme, savedDark, savedLang, savedGuest]) => {
            if (savedTheme) setThemeIdState(savedTheme as ThemeId);
            if (savedDark === "true") setIsDarkState(true);
            if (savedLang === "en" || savedLang === "vi") setLanguageState(savedLang);
            if (savedGuest) setGuestNameState(savedGuest);
        });
    }, []);

    const loadUserProfile = async (firebaseUser: User) => {
        try {
            const ref = doc(db, "users", firebaseUser.uid);
            const snap = await getDoc(ref);
            if (snap.exists()) {
                setProfile({ uid: firebaseUser.uid, ...(snap.data() as Omit<UserProfile, "uid">) });
            } else {
                const newProfile: UserProfile = {
                    uid: firebaseUser.uid,
                    email: firebaseUser.email || "",
                    displayName: firebaseUser.displayName || firebaseUser.email?.split("@")[0] || "Learner",
                    photoURL: firebaseUser.photoURL || "",
                    role: "user",
                    snowyCoins: 0,
                };
                await setDoc(ref, {
                    ...newProfile,
                    createdAt: serverTimestamp(),
                    lastLogin: serverTimestamp(),
                });
                setProfile(newProfile);
            }
        } catch (err) {
            console.error("Could not load mobile user profile:", err);
        }
    };

    useEffect(() => {
        const unsub = onAuthStateChanged(auth, async (u) => {
            setUser(u);
            if (u) {
                await loadUserProfile(u);
            } else {
                setProfile(null);
            }
            setAuthLoading(false);
        });
        return () => unsub();
    }, []);

    const setGuestName = async (name: string) => {
        setGuestNameState(name);
        await AsyncStorage.setItem("mq_guest_name", name);
    };

    const loginEmail = async (email: string, pass: string) => {
        await signInWithEmailAndPassword(auth, email.trim(), pass);
    };

    const registerEmail = async (email: string, pass: string, name: string) => {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), pass);
        if (name.trim()) {
            await updateProfile(cred.user, { displayName: name.trim() });
        }
        await loadUserProfile(cred.user);
    };

    const loginGoogleWithIdToken = async (idToken: string) => {
        const credential = GoogleAuthProvider.credential(idToken);
        await signInWithCredential(auth, credential);
    };

    const loginGoogleWeb = async () => {
        await signInWithPopup(auth, googleProvider);
    };

    const logout = async () => {
        await signOut(auth);
        setProfile(null);
    };

    const refreshProfile = async () => {
        if (user) await loadUserProfile(user);
    };

    const setThemeId = async (id: ThemeId) => {
        setThemeIdState(id);
        await AsyncStorage.setItem("mq_theme_id", id);
    };

    const toggleDark = async () => {
        const next = !isDark;
        setIsDarkState(next);
        await AsyncStorage.setItem("mq_is_dark", String(next));
    };

    const setLanguage = async (lang: Language) => {
        setLanguageState(lang);
        await AsyncStorage.setItem("mq_lang", lang);
    };

    const tr = (vi: string, en: string) => (language === "vi" ? vi : en);
    const tokens = getThemeTokens(themeId, isDark);

    return (
        <AppContext.Provider
            value={{
                user,
                profile,
                isAdmin: profile?.role === "admin",
                authLoading,
                guestName,
                setGuestName,
                loginEmail,
                registerEmail,
                loginGoogleWithIdToken,
                loginGoogleWeb,
                logout,
                refreshProfile,
                themeId,
                setThemeId,
                isDark,
                toggleDark,
                tokens,
                language,
                setLanguage,
                tr,
            }}
        >
            {children}
        </AppContext.Provider>
    );
}

export function useApp() {
    const ctx = useContext(AppContext);
    if (!ctx) throw new Error("useApp must be used inside AppProvider");
    return ctx;
}
