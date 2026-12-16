import React, { useEffect, useState } from "react";
import { Alert, RefreshControl, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { addDoc, collection, getDocs, query, serverTimestamp, where } from "firebase/firestore";
import { GraduationCap, Plus, Users } from "lucide-react-native";
import { useApp } from "../../contexts/AppContext";
import { db } from "../../lib/firebase";
import { fetchUserClassrooms, MobileClassroom } from "../../lib/quizService";
import { ArcadeBadge, ArcadeButton, ArcadeCard, ArcadeHeader, ArcadeInput } from "../../components/ArcadeUI";
import { useRouter } from "expo-router";

export default function ClassroomScreen() {
    const { tokens, tr, user, profile } = useApp();
    const router = useRouter();
    const [classes, setClasses] = useState<MobileClassroom[]>([]);
    const [refreshing, setRefreshing] = useState(false);
    const [joinCode, setJoinCode] = useState("");
    const [newClassName, setNewClassName] = useState("");

    const loadClasses = async () => {
        if (!user) return;
        setRefreshing(true);
        try {
            setClasses(await fetchUserClassrooms(user.uid));
        } catch (err) {
            console.error("Failed to load classrooms:", err);
        } finally {
            setRefreshing(false);
        }
    };

    useEffect(() => {
        void loadClasses();
    }, [user]);

    const handleJoinClass = async () => {
        if (!user || !joinCode.trim()) return;
        try {
            const q = query(collection(db, "classrooms"), where("joinCode", "==", joinCode.trim().toUpperCase()));
            const snap = await getDocs(q);
            if (snap.empty) {
                Alert.alert(tr("Không tìm thấy", "Not found"), tr("Mã lớp học không tồn tại.", "Class code not found."));
                return;
            }
            const classDoc = snap.docs[0];
            await addDoc(collection(db, "classroom_memberships"), {
                classId: classDoc.id,
                userId: user.uid,
                userName: profile?.displayName || user.email || "Student",
                role: "student",
                joinedAt: serverTimestamp(),
            });
            setJoinCode("");
            await loadClasses();
            Alert.alert(tr("Thành công", "Success"), tr("Đã tham gia lớp học!", "Joined classroom!"));
        } catch (err) {
            Alert.alert("Error", err instanceof Error ? err.message : "Could not join class");
        }
    };

    const handleCreateClass = async () => {
        if (!user || !newClassName.trim()) return;
        try {
            const code = Math.random().toString(36).substring(2, 8).toUpperCase();
            await addDoc(collection(db, "classrooms"), {
                name: newClassName.trim(),
                joinCode: code,
                ownerId: user.uid,
                ownerName: profile?.displayName || user.email || "Teacher",
                createdAt: serverTimestamp(),
            });
            setNewClassName("");
            await loadClasses();
            Alert.alert(tr("Đã tạo lớp", "Class created"), `${tr("Mã tham gia", "Join code")}: ${code}`);
        } catch (err) {
            Alert.alert("Error", err instanceof Error ? err.message : "Could not create class");
        }
    };

    return (
        <SafeAreaView style={{ flex: 1, backgroundColor: tokens.background }} edges={["top"]}>
            <ScrollView
                contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={loadClasses} />}
            >
                <ArcadeHeader
                    eyebrow={tr("KHÔNG GIAN LỚP HỌC", "CLASSROOM WORKSPACE")}
                    title={tr("Lớp học & bài tập", "Classes & Assignments")}
                    subtitle={tr("Tham gia lớp bằng mã, theo dõi bài tập và học nhóm.", "Join classes by code, track assignments, and study together.")}
                    rightSlot={<GraduationCap size={32} color={tokens.primary} />}
                />

                {!user ? (
                    <ArcadeCard style={{ alignItems: "center", gap: 12, paddingVertical: 28 }}>
                        <Users size={36} color={tokens.primary} />
                        <Text style={{ fontSize: 16, fontWeight: "900", color: tokens.foreground }}>
                            {tr("Đăng nhập để sử dụng lớp học", "Sign in to use classrooms")}
                        </Text>
                        <ArcadeButton title={tr("Đi tới Đăng nhập", "Go to Sign In")} onPress={() => router.push("/(tabs)/profile")} />
                    </ArcadeCard>
                ) : (
                    <View style={{ gap: 14 }}>
                        <ArcadeCard style={{ gap: 10 }}>
                            <Text style={{ fontSize: 14, fontWeight: "900", color: tokens.foreground }}>
                                {tr("Tham gia lớp học", "Join a Classroom")}
                            </Text>
                            <View style={{ flexDirection: "row", gap: 8 }}>
                                <ArcadeInput
                                    value={joinCode}
                                    onChangeText={t => setJoinCode(t.toUpperCase())}
                                    placeholder={tr("Nhập mã lớp...", "Enter class code...")}
                                    style={{ flex: 1 }}
                                />
                                <ArcadeButton title={tr("Tham gia", "Join")} onPress={handleJoinClass} />
                            </View>
                        </ArcadeCard>

                        <ArcadeCard style={{ gap: 10 }}>
                            <Text style={{ fontSize: 14, fontWeight: "900", color: tokens.foreground }}>
                                {tr("Tạo lớp học mới", "Create a Classroom")}
                            </Text>
                            <View style={{ flexDirection: "row", gap: 8 }}>
                                <ArcadeInput
                                    value={newClassName}
                                    onChangeText={setNewClassName}
                                    placeholder={tr("Tên lớp học...", "Class name...")}
                                    style={{ flex: 1 }}
                                />
                                <ArcadeButton
                                    title={tr("Tạo", "Create")}
                                    variant="secondary"
                                    onPress={handleCreateClass}
                                    icon={<Plus size={16} color={tokens.secondaryForeground} />}
                                />
                            </View>
                        </ArcadeCard>

                        <Text style={{ fontSize: 16, fontWeight: "900", color: tokens.foreground, marginTop: 4 }}>
                            {tr("Lớp của bạn", "Your Classes")} ({classes.length})
                        </Text>
                        {classes.length === 0 ? (
                            <ArcadeCard>
                                <Text style={{ textAlign: "center", color: tokens.mutedForeground, fontWeight: "600" }}>
                                    {tr("Bạn chưa tham gia lớp học nào.", "You haven't joined any classrooms yet.")}
                                </Text>
                            </ArcadeCard>
                        ) : (
                            classes.map(cls => (
                                <ArcadeCard key={cls.id} style={{ gap: 6 }}>
                                    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                                        <Text style={{ fontSize: 16, fontWeight: "900", color: tokens.foreground }}>{cls.name}</Text>
                                        <ArcadeBadge label={`${tr("MÃ", "CODE")}: ${cls.joinCode}`} />
                                    </View>
                                    <Text style={{ fontSize: 12, fontWeight: "600", color: tokens.mutedForeground }}>
                                        {tr("Giáo viên", "Teacher")}: {cls.ownerName || "Teacher"}
                                    </Text>
                                </ArcadeCard>
                            ))
                        )}
                    </View>
                )}
            </ScrollView>
        </SafeAreaView>
    );
}
