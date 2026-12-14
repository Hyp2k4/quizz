"use client";

import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import {
    User,
    signInWithPopup,
    signOut,
    onAuthStateChanged
} from "firebase/auth";
import { auth, googleProvider } from "@/lib/firebase";
import { getMonkoinBalance } from "@/services/monkoinService";
import { DEFAULT_THEME_TEMPLATE, isThemeTemplateId, type ThemeTemplateId } from "@/lib/themes";

export interface UserData {
    uid: string;
    email: string;
    displayName: string;
    photoURL: string;
    role: string;
    membershipExpiresAt?: string | Date | { toDate: () => Date } | null;
    membershipTier?: "vip" | "svip";
    gender?: 'male' | 'female';
    snowyCoins?: number;
    ownedCostumes?: string[];
    equippedCostume?: string;
    equippedCostumeUrl?: string;
    equippedCostumeItem?: any;
    themeTemplate?: ThemeTemplateId;
    fontFamily?: 'geist' | 'times' | 'mono' | 'arial' | 'georgia';
    mascotStyle?: 'lustio' | 'anonymous';
    equippedMascotCostume?: 'crown' | 'scarf' | 'wizard' | 'ninja' | null;
    inventory?: Record<string, number>; // For power-ups
    createdAt?: any;
    lastLogin?: any;
}

interface AuthContextType {
    user: User | null;
    userData: UserData | null;
    loading: boolean;
    isAdmin: boolean;
    guestName: string | null;
    setGuestName: (name: string) => void;
    login: () => Promise<void>;
    logout: () => Promise<void>;
    refreshUserData: () => Promise<void>;
    sessionExpired: boolean;
    clearSessionExpired: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);
const SESSION_DURATION_MS = 12 * 60 * 60 * 1000;
const SESSION_STARTED_KEY = "lustio_session_started";

export function AuthProvider({ children }: { children: React.ReactNode }) {
    const [user, setUser] = useState<User | null>(null);
    const [userData, setUserData] = useState<UserData | null>(null);
    const [isAdmin, setIsAdmin] = useState(false);
    const [loading, setLoading] = useState(true);
    const [guestName, setGuestNameState] = useState<string | null>(null);
    const [sessionExpired, setSessionExpired] = useState(false);
    const loginInProgress = useRef(false);

    useEffect(() => {
        const storedFont = localStorage.getItem("fontFamily");
        if (storedFont) {
            document.documentElement.dataset.fontFamily = storedFont;
        }
        const storedThemeTemplate = localStorage.getItem("themeTemplate");
        document.documentElement.dataset.themeTemplate = isThemeTemplateId(storedThemeTemplate)
            ? storedThemeTemplate
            : DEFAULT_THEME_TEMPLATE;
    }, []);

    useEffect(() => {
        if (userData?.fontFamily) {
            document.documentElement.dataset.fontFamily = userData.fontFamily;
            localStorage.setItem("fontFamily", userData.fontFamily);
        }
    }, [userData?.fontFamily]);

    useEffect(() => {
        if (userData?.themeTemplate) {
            const activeTheme = isThemeTemplateId(userData.themeTemplate)
                ? userData.themeTemplate
                : DEFAULT_THEME_TEMPLATE;
            document.documentElement.dataset.themeTemplate = activeTheme;
            localStorage.setItem("themeTemplate", activeTheme);
        }
    }, [userData?.themeTemplate]);

    useEffect(() => {
        if (!user) return;
        const checkSession = async () => {
            const started = Number(localStorage.getItem(SESSION_STARTED_KEY));
            if (started && Date.now() - started >= SESSION_DURATION_MS) {
                localStorage.removeItem(SESSION_STARTED_KEY);
                setSessionExpired(true);
                setUser(null);
                setUserData(null);
                setIsAdmin(false);
                await signOut(auth);
            }
        };
        const interval = window.setInterval(checkSession, 60 * 1000);
        return () => window.clearInterval(interval);
    }, [user]);

    useEffect(() => {
        // Check local storage for guest name
        const storedGuest = localStorage.getItem("guestName");
        if (storedGuest) setGuestNameState(storedGuest);

        const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
            if (currentUser) {
                const storedStarted = Number(localStorage.getItem(SESSION_STARTED_KEY));
                const startedAt = storedStarted || Date.now();
                if (!storedStarted) {
                    localStorage.setItem(SESSION_STARTED_KEY, String(startedAt));
                } else if (Date.now() - startedAt >= SESSION_DURATION_MS) {
                    localStorage.removeItem(SESSION_STARTED_KEY);
                    setSessionExpired(true);
                    setUser(null);
                    setUserData(null);
                    setIsAdmin(false);
                    await signOut(auth);
                    setLoading(false);
                    return;
                }
            }
            setUser(currentUser);
            
            if (currentUser) {
                // Sync user to Firestore
                try {
                    const { doc, getDoc, setDoc, serverTimestamp } = await import("firebase/firestore");
                    const { db } = await import("@/lib/firebase");
                    const userRef = doc(db, "users", currentUser.uid);
                    const userSnap = await getDoc(userRef);
                    
                    if (!userSnap.exists()) {
                        const newUserData = {
                            uid: currentUser.uid,
                            email: currentUser.email || '',
                            displayName: currentUser.displayName || '',
                            photoURL: currentUser.photoURL || '',
                            role: 'user', // Default role
                            snowyCoins: 0,
                            ownedCostumes: [],
                            createdAt: serverTimestamp(),
                            lastLogin: serverTimestamp()
                        };
                        await setDoc(userRef, newUserData);
                        setIsAdmin(false);
                        const balance = await getMonkoinBalance();
                        setUserData({
                            ...newUserData,
                            snowyCoins: balance,
                            createdAt: null,
                            lastLogin: null,
                        } as UserData);
                    } else {
                        const profile = userSnap.data() as UserData;
                        const expiry = profile.membershipExpiresAt && typeof profile.membershipExpiresAt === "object" && "toDate" in profile.membershipExpiresAt
                            ? profile.membershipExpiresAt.toDate().getTime()
                            : profile.membershipExpiresAt
                                ? new Date(profile.membershipExpiresAt).getTime()
                                : Number.NaN;
                        const membershipExpired = (profile.role === "vip" || profile.role === "svip")
                            && (!Number.isFinite(expiry) || expiry <= Date.now());
                        const uData = membershipExpired
                            ? { ...profile, role: "user", membershipTier: undefined, membershipExpiresAt: null }
                            : profile;
                        setIsAdmin(uData.role === 'admin');
                        if (uData.role === 'admin') {
                            void (async () => {
                                try {
                                    const idToken = await currentUser.getIdToken();
                                    await fetch("/api/admin/ai-chat", {
                                        headers: { Authorization: `Bearer ${idToken}` },
                                        cache: "no-store",
                                    });
                                } catch (error) {
                                    console.error("Could not sync admin AI role:", error);
                                }
                            })();
                        }
                        await setDoc(userRef, {
                            lastLogin: serverTimestamp(),
                            displayName: currentUser.displayName,
                            photoURL: currentUser.photoURL,
                        }, { merge: true });
                        const balance = await getMonkoinBalance();
                        setUserData({ ...uData, snowyCoins: balance });
                    }
                } catch (error) {
                    console.error("Error syncing user:", error);
                }
            } else {
                setIsAdmin(false);
                setUserData(null);
            }
            
            setLoading(false);
        });

        return () => unsubscribe();
    }, []);

    const setGuestName = (name: string) => {
        setGuestNameState(name);
        localStorage.setItem("guestName", name);
    };

    const login = async () => {
        if (loginInProgress.current) return;
        loginInProgress.current = true;
        try {
            await signInWithPopup(auth, googleProvider);
            localStorage.setItem(SESSION_STARTED_KEY, String(Date.now()));
            setSessionExpired(false);
        } catch (error) {
            const errorCode = error && typeof error === "object" && "code" in error
                ? error.code
                : undefined;
            if (errorCode !== "auth/cancelled-popup-request") {
                console.error("Login failed", error);
            }
        } finally {
            loginInProgress.current = false;
        }
    };

    const logout = async () => {
        try {
            await signOut(auth);
            localStorage.removeItem(SESSION_STARTED_KEY);
            setIsAdmin(false);
        } catch (error) {
            console.error("Logout failed", error);
        }
    };

    const clearSessionExpired = () => setSessionExpired(false);

    const refreshUserData = async () => {
        if (!user) return;
        try {
            const { doc, getDoc } = await import("firebase/firestore");
            const { db } = await import("@/lib/firebase");
            const userRef = doc(db, "users", user.uid);
            const userSnap = await getDoc(userRef);
            if (userSnap.exists()) {
                const profile = userSnap.data() as UserData;
                const balance = await getMonkoinBalance();
                setUserData({ ...profile, snowyCoins: balance });
            }
        } catch (error) {
            console.error("Error refreshing user data:", error);
        }
    };

    return (
        <AuthContext.Provider value={{ user, userData, loading, isAdmin, guestName, setGuestName, login, logout, refreshUserData, sessionExpired, clearSessionExpired }}>
            {children}
        </AuthContext.Provider>
    );
}

export function useAuth() {
    const context = useContext(AuthContext);
    if (context === undefined) {
        throw new Error("useAuth must be used within an AuthProvider");
    }
    return context;
}
