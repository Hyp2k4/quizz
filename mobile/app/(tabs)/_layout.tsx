import React from "react";
import { Tabs } from "expo-router";
import { Home, BookOpen, GraduationCap, ShoppingBag, User } from "lucide-react-native";
import { useApp } from "../../contexts/AppContext";

export default function TabLayout() {
    const { tokens, tr } = useApp();
    return (
        <Tabs
            screenOptions={{
                headerShown: false,
                tabBarActiveTintColor: tokens.primary,
                tabBarInactiveTintColor: tokens.mutedForeground,
                tabBarStyle: {
                    backgroundColor: tokens.card,
                    borderTopWidth: 2,
                    borderTopColor: tokens.border,
                    height: 66,
                    paddingBottom: 8,
                    paddingTop: 6,
                },
                tabBarLabelStyle: {
                    fontSize: 11,
                    fontWeight: "800",
                },
            }}
        >
            <Tabs.Screen
                name="index"
                options={{
                    title: tr("Trang chủ", "Home"),
                    tabBarIcon: ({ color, size }) => <Home color={color} size={size} />,
                }}
            />
            <Tabs.Screen
                name="courses"
                options={{
                    title: tr("Khóa học", "Courses"),
                    tabBarIcon: ({ color, size }) => <BookOpen color={color} size={size} />,
                }}
            />
            <Tabs.Screen
                name="classroom"
                options={{
                    title: tr("Lớp học", "Classroom"),
                    tabBarIcon: ({ color, size }) => <GraduationCap color={color} size={size} />,
                }}
            />
            <Tabs.Screen
                name="shop"
                options={{
                    title: tr("Cửa hàng", "Shop"),
                    tabBarIcon: ({ color, size }) => <ShoppingBag color={color} size={size} />,
                }}
            />
            <Tabs.Screen
                name="profile"
                options={{
                    title: tr("Cá nhân", "Profile"),
                    tabBarIcon: ({ color, size }) => <User color={color} size={size} />,
                }}
            />
        </Tabs>
    );
}
