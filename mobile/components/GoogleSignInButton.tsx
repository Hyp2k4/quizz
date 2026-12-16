import React, { useState } from "react";
import { Alert, Platform } from "react-native";
import * as WebBrowser from "expo-web-browser";
import * as Google from "expo-auth-session/providers/google";
import { useApp } from "../contexts/AppContext";
import { GOOGLE_AUTH_CONFIG } from "../lib/firebase";
import { ArcadeButton } from "./ArcadeUI";

WebBrowser.maybeCompleteAuthSession();

function NativeGoogleSignInButton() {
    const { tr, loginGoogleWithIdToken } = useApp();
    const [loading, setLoading] = useState(false);

    const [request, , promptAsync] = Google.useIdTokenAuthRequest({
        webClientId: GOOGLE_AUTH_CONFIG.webClientId || undefined,
        iosClientId: GOOGLE_AUTH_CONFIG.iosClientId || undefined,
        androidClientId: GOOGLE_AUTH_CONFIG.androidClientId || undefined,
    });

    const handlePress = async () => {
        if (!request || loading) return;
        setLoading(true);
        try {
            const result = await promptAsync();
            if (result.type === "success") {
                const idToken = result.params?.id_token;
                if (!idToken) {
                    Alert.alert(
                        tr("Lỗi đăng nhập Google", "Google Sign-In Error"),
                        tr("Không nhận được ID token từ Google.", "Did not receive an ID token from Google.")
                    );
                    return;
                }
                await loginGoogleWithIdToken(idToken);
            } else if (result.type === "error") {
                Alert.alert(
                    tr("Lỗi đăng nhập Google", "Google Sign-In Error"),
                    result.error?.message || tr("Đăng nhập thất bại.", "Sign-in failed.")
                );
            }
        } catch (err) {
            Alert.alert(
                tr("Lỗi đăng nhập Google", "Google Sign-In Error"),
                err instanceof Error ? err.message : "Failed"
            );
        } finally {
            setLoading(false);
        }
    };

    return (
        <ArcadeButton
            title={loading ? tr("Đang kết nối Google...", "Connecting Google...") : tr("Tiếp tục với Google", "Continue with Google")}
            variant="outline"
            disabled={!request || loading}
            onPress={() => void handlePress()}
        />
    );
}

export function GoogleSignInButton() {
    const { tr, loginGoogleWeb } = useApp();
    const [webLoading, setWebLoading] = useState(false);

    if (Platform.OS === "web") {
        const handleWebGoogle = async () => {
            if (webLoading) return;
            setWebLoading(true);
            try {
                await loginGoogleWeb();
            } catch (err) {
                Alert.alert(
                    tr("Lỗi đăng nhập Google", "Google Sign-In Error"),
                    err instanceof Error ? err.message : "Failed"
                );
            } finally {
                setWebLoading(false);
            }
        };

        return (
            <ArcadeButton
                title={webLoading ? tr("Đang kết nối Google...", "Connecting Google...") : tr("Tiếp tục với Google", "Continue with Google")}
                variant="outline"
                disabled={webLoading}
                onPress={() => void handleWebGoogle()}
            />
        );
    }

    const hasPlatformClientId = Platform.select({
        ios: Boolean(GOOGLE_AUTH_CONFIG.iosClientId),
        android: Boolean(GOOGLE_AUTH_CONFIG.androidClientId),
        default: Boolean(GOOGLE_AUTH_CONFIG.webClientId),
    });

    if (!hasPlatformClientId) {
        const missingVar = Platform.OS === "ios"
            ? "EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID"
            : "EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID";

        return (
            <ArcadeButton
                title={tr("Tiếp tục với Google", "Continue with Google")}
                variant="outline"
                onPress={() =>
                    Alert.alert(
                        tr("Chưa cấu hình Google OAuth", "Google OAuth Not Configured"),
                        tr(
                            `Hãy thêm ${missingVar} (và EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID) vào file mobile/.env để bật đăng nhập Google trên thiết bị.`,
                            `Please add ${missingVar} (and EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID) to mobile/.env to enable Google Sign-In on native devices.`
                        )
                    )
                }
            />
        );
    }

    return <NativeGoogleSignInButton />;
}
