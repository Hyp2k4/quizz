"use client";

import { useEffect, useState } from "react";
import { Activity, Send, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { createNotification } from "@/services/quizService";
import { ClassroomPresence, StudySession } from "@/services/classroomService";
import { LustioMascot } from "@/components/character/LustioMascot";

export function ClassroomActivityDialog({
    activeMembers,
    quizCounts,
    activeRooms,
    currentUserId,
    inviterName,
    classTitle,
    language,
    onClose
}: {
    activeMembers: ClassroomPresence[];
    quizCounts: [string, number][];
    activeRooms: StudySession[];
    currentUserId: string;
    inviterName: string;
    classTitle: string;
    language: string;
    onClose: () => void;
}) {
    const [selectedRoomId, setSelectedRoomId] = useState(activeRooms[0]?.id || "");
    const [invitingUserId, setInvitingUserId] = useState("");
    const isVietnamese = language === "vi";

    useEffect(() => {
        if (!activeRooms.some(room => room.id === selectedRoomId)) {
            setSelectedRoomId(activeRooms[0]?.id || "");
        }
    }, [activeRooms, selectedRoomId]);

    const handleInvite = async (person: ClassroomPresence) => {
        const room = activeRooms.find(item => item.id === selectedRoomId);
        if (!room || person.userId === currentUserId) return;
        const roomTitle = room.roomTitle || room.quizTitle || (room.roomType === "voice" ? "Voice chat" : "Quiz room");
        setInvitingUserId(person.userId);
        try {
            await createNotification({
                userId: person.userId,
                type: "invitation",
                title: isVietnamese ? `${inviterName} mời bạn vào phòng` : `${inviterName} invited you to a room`,
                message: isVietnamese ? `Tham gia ${roomTitle} trong lớp ${classTitle}.` : `Join ${roomTitle} in ${classTitle}.`,
                link: `/classroom/study/${room.id}`
            });
            toast.success(isVietnamese ? `Đã gửi lời mời cho ${person.displayName}.` : `Invitation sent to ${person.displayName}.`);
        } catch (error) {
            console.error("Could not send classroom room invitation:", error);
            toast.error(isVietnamese ? "Không thể gửi lời mời." : "Could not send the invitation.");
        } finally {
            setInvitingUserId("");
        }
    };

    const getActivityText = (person: ClassroomPresence) => {
        if (person.quizTitle) {
            return `${isVietnamese ? "Đang làm bài" : "Studying"}: ${person.quizTitle}`;
        }
        if (person.activityType === "voice") {
            return `${isVietnamese ? "Đang voice chat" : "In voice chat"}${person.activityTitle ? `: ${person.activityTitle}` : ""}`;
        }
        if (person.activityType === "practice") {
            return `${isVietnamese ? "Đang luyện tập" : "Practicing"}${person.activityTitle ? `: ${person.activityTitle}` : ""}`;
        }
        return isVietnamese ? "Đang hoạt động trong ứng dụng" : "Active in the app";
    };

    return (
        <div
            className="fixed inset-0 z-[120] flex items-center justify-center bg-black/50 p-4"
            role="presentation"
            onMouseDown={event => {
                if (event.target === event.currentTarget) onClose();
            }}
        >
            <Card role="dialog" aria-modal="true" aria-labelledby="class-activity-title" className="max-h-[85vh] w-full max-w-2xl overflow-y-auto">
                <CardContent className="space-y-5 p-6">
                    <div className="flex items-start justify-between gap-4">
                        <div>
                            <h2 id="class-activity-title" className="flex items-center gap-2 text-xl font-bold">
                                <Activity className="h-5 w-5 text-emerald-500" />
                                {isVietnamese ? "Đang hoạt động" : "Currently active"}
                            </h2>
                            <p className="mt-1 text-sm text-[rgb(var(--muted-foreground))]">
                                {isVietnamese
                                    ? `${activeMembers.length} người đang hoạt động · ${activeMembers.filter(person => !!person.quizTitle).length} người đang làm trắc nghiệm`
                                    : `${activeMembers.length} active · ${activeMembers.filter(person => !!person.quizTitle).length} studying quizzes`}
                            </p>
                        </div>
                        <Button variant="ghost" size="icon" aria-label={isVietnamese ? "Đóng" : "Close"} onClick={onClose}>
                            <X className="h-5 w-5" />
                        </Button>
                    </div>

                    {quizCounts.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                            {quizCounts.map(([title, count]) => (
                                <span key={title} className="rounded-full bg-sky-100 px-3 py-1 text-xs font-semibold text-sky-800 dark:bg-sky-950 dark:text-sky-200">
                                    {title} · {count}
                                </span>
                            ))}
                        </div>
                    )}

                    {activeRooms.length > 0 ? (
                        <label className="block text-sm font-semibold">
                            {isVietnamese ? "Mời vào phòng đang mở" : "Invite to an open room"}
                            <select
                                value={selectedRoomId}
                                onChange={event => setSelectedRoomId(event.target.value)}
                                className="mt-1 h-11 w-full rounded-xl border border-[rgb(var(--border))] bg-[rgb(var(--card))] px-3 font-normal"
                            >
                                {activeRooms.map(room => (
                                    <option key={room.id} value={room.id}>
                                        {room.roomTitle || room.quizTitle || (room.roomType === "voice" ? "Voice room" : "Quiz room")}
                                    </option>
                                ))}
                            </select>
                        </label>
                    ) : (
                        <p className="rounded-xl bg-[rgb(var(--secondary))] p-3 text-sm text-[rgb(var(--muted-foreground))]">
                            {isVietnamese ? "Chưa có phòng nào đang mở để mời." : "There are no open rooms to invite people to."}
                        </p>
                    )}

                    <div className="space-y-2">
                        {activeMembers.map(person => (
                            <div key={person.userId} className="flex items-center justify-between gap-3 rounded-xl border border-[rgb(var(--border))] p-3">
                                <div className="flex min-w-0 items-center gap-3">
                                    <LustioMascot
                                        className="h-14 w-14 shrink-0"
                                        mood={person.mascotStyle === "anonymous" ? "anonymous" : "happy"}
                                        costume={person.equippedMascotCostume}
                                    />
                                    <div className="min-w-0">
                                        <p className="truncate font-semibold">{person.displayName}{person.userId === currentUserId ? (isVietnamese ? " (bạn)" : " (you)") : ""}</p>
                                        <p className="truncate text-sm text-[rgb(var(--muted-foreground))]">{getActivityText(person)}</p>
                                    </div>
                                </div>
                                {person.userId !== currentUserId && (
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        disabled={!activeRooms.length || !!invitingUserId}
                                        onClick={() => void handleInvite(person)}
                                        className="shrink-0 gap-2"
                                    >
                                        <Send className="h-4 w-4" />
                                        {invitingUserId === person.userId
                                            ? (isVietnamese ? "Đang gửi..." : "Sending...")
                                            : (isVietnamese ? "Mời" : "Invite")}
                                    </Button>
                                )}
                            </div>
                        ))}
                        {activeMembers.length === 0 && (
                            <p className="py-8 text-center text-sm text-[rgb(var(--muted-foreground))]">
                                {isVietnamese ? "Hiện không có ai hoạt động trong lớp." : "No class members are currently active."}
                            </p>
                        )}
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}
