import React from "react";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { AppProvider, useApp } from "../contexts/AppContext";

function RootNavigator() {
    const { tokens, isDark, tr } = useApp();
    return (
        <>
            <StatusBar style={isDark ? "light" : "dark"} />
            <Stack
                screenOptions={{
                    headerStyle: { backgroundColor: tokens.card },
                    headerTintColor: tokens.foreground,
                    headerTitleStyle: { fontWeight: "900" },
                    contentStyle: { backgroundColor: tokens.background },
                }}
            >
                <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
                <Stack.Screen name="quiz/[id]" options={{ title: tr("Chi tiết Quiz", "Quiz Detail") }} />
                <Stack.Screen name="practice/[id]" options={{ title: tr("Luyện tập", "Practice") }} />
                <Stack.Screen name="flashcards/[id]" options={{ title: tr("Thẻ ghi nhớ", "Flashcards") }} />
                <Stack.Screen name="builder" options={{ title: tr("Tạo Quiz mới", "Create Quiz") }} />
                <Stack.Screen name="review" options={{ title: tr("Ôn câu sai", "Wrong Questions") }} />
                <Stack.Screen name="admin" options={{ title: tr("Quản trị viên", "Admin Dashboard") }} />
            </Stack>
        </>
    );
}

export default function RootLayout() {
    return (
        <AppProvider>
            <RootNavigator />
        </AppProvider>
    );
}
