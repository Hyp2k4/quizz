"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { getQuizById } from "@/services/quizService";
import {
    Classroom,
    getMyClassrooms,
    getStudySessionById,
    PresenceActivity,
    updateClassroomPresence
} from "@/services/classroomService";

const defaultActivity: PresenceActivity = {
    activityType: "app",
    activityTitle: null,
    quizId: null,
    quizTitle: null
};
const emptyClassrooms: Classroom[] = [];

async function getActivityForPath(pathname: string): Promise<PresenceActivity> {
    const segments = pathname.split("/").filter(Boolean);

    if (segments[0] === "courses" && segments[1]) {
        const quiz = await getQuizById(segments[1]);
        return {
            activityType: "quiz",
            activityTitle: quiz?.title || null,
            quizId: segments[1],
            quizTitle: quiz?.title || null
        };
    }

    if (segments[0] === "practice" && segments[1]) {
        return {
            activityType: "practice",
            activityTitle: segments[1],
            quizId: null,
            quizTitle: null
        };
    }

    if (segments[0] === "mock-exam" && segments[1]) {
        return {
            activityType: "practice",
            activityTitle: segments[1],
            quizId: null,
            quizTitle: null
        };
    }

    if (segments[0] === "classroom" && segments[1] === "study" && segments[2]) {
        const session = await getStudySessionById(segments[2]);
        if (session?.roomType === "voice") {
            return {
                activityType: "voice",
                activityTitle: session.roomTitle || null,
                quizId: null,
                quizTitle: null
            };
        }
        if (session) {
            return {
                activityType: "quiz",
                activityTitle: session.roomTitle || session.quizTitle,
                quizId: session.quizId,
                quizTitle: session.quizTitle
            };
        }
    }

    return defaultActivity;
}

export function ClassroomPresenceTracker() {
    const { user, userData } = useAuth();
    const pathname = usePathname();
    const [classroomData, setClassroomData] = useState<{ userId: string; items: Classroom[] } | null>(null);
    const [activity, setActivity] = useState<PresenceActivity>(defaultActivity);
    const classrooms = classroomData && classroomData.userId === user?.uid ? classroomData.items : emptyClassrooms;

    useEffect(() => {
        if (!user) return;
        let cancelled = false;
        const refreshClassrooms = async () => {
            try {
                const nextClassrooms = await getMyClassrooms(user.uid);
                if (!cancelled) setClassroomData({ userId: user.uid, items: nextClassrooms });
            } catch (error) {
                console.error("Could not load classrooms for presence:", error);
            }
        };

        void refreshClassrooms();
        const refreshTimer = window.setInterval(() => void refreshClassrooms(), 45_000);
        window.addEventListener("classroom-memberships-changed", refreshClassrooms);
        return () => {
            cancelled = true;
            window.clearInterval(refreshTimer);
            window.removeEventListener("classroom-memberships-changed", refreshClassrooms);
        };
    }, [user]);

    useEffect(() => {
        let cancelled = false;
        getActivityForPath(pathname).then(nextActivity => {
            if (!cancelled) setActivity(nextActivity);
        }).catch(error => {
            console.error("Could not determine current activity:", error);
            if (!cancelled) setActivity(defaultActivity);
        });
        return () => { cancelled = true; };
    }, [pathname]);

    useEffect(() => {
        if (!user || classrooms.length === 0) return;
        let cancelled = false;
        const publishPresence = async (isActive: boolean) => {
            try {
                await Promise.all(classrooms.map(classroom => updateClassroomPresence(
                    classroom.id,
                    user.uid,
                    user.displayName || user.email || "User",
                    activity,
                    isActive,
                    {
                        mascotStyle: userData?.mascotStyle,
                        equippedMascotCostume: userData?.equippedMascotCostume
                    }
                )));
            } catch (error) {
                if (!cancelled) console.error("Could not update classroom presence:", error);
            }
        };

        const heartbeat = () => {
            if (document.visibilityState === "visible") void publishPresence(true);
        };
        const onVisibilityChange = () => {
            if (document.visibilityState === "visible") void publishPresence(true);
        };

        heartbeat();
        const heartbeatTimer = window.setInterval(heartbeat, 20_000);
        document.addEventListener("visibilitychange", onVisibilityChange);
        return () => {
            cancelled = true;
            window.clearInterval(heartbeatTimer);
            document.removeEventListener("visibilitychange", onVisibilityChange);
        };
    }, [activity, classrooms, user]);

    return null;
}
