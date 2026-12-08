"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, Clipboard, GraduationCap, Plus, Users } from "lucide-react";
import { Navbar } from "@/components/layout/Navbar";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { getUserQuizzes, QuizData } from "@/services/quizService";
import {
    AssignmentSubmission,
    ClassAssignment,
    Classroom,
    ClassroomMember,
    StudySession,
    createClassAssignment,
    createClassroom,
    createQuizStudyRoom,
    createVoiceStudyRoom,
    getAssignmentSubmissions,
    getClassAssignments,
    getClassroomMembers,
    getClassStudySessions,
    getMyClassrooms,
    joinClassroom
} from "@/services/classroomService";
import { toast } from "sonner";

export default function ClassroomPage() {
    const { user, loading: authLoading, login } = useAuth();
    const { language } = useLanguage();
    const [classrooms, setClassrooms] = useState<Classroom[]>([]);
    const [selectedId, setSelectedId] = useState("");
    const [members, setMembers] = useState<ClassroomMember[]>([]);
    const [assignments, setAssignments] = useState<ClassAssignment[]>([]);
    const [studySessions, setStudySessions] = useState<StudySession[]>([]);
    const [submissions, setSubmissions] = useState<Record<string, AssignmentSubmission[]>>({});
    const [quizzes, setQuizzes] = useState<QuizData[]>([]);
    const [classTitle, setClassTitle] = useState("");
    const [joinCode, setJoinCode] = useState("");
    const [assignmentTitle, setAssignmentTitle] = useState("");
    const [quizId, setQuizId] = useState("");
    const [studyQuizId, setStudyQuizId] = useState("");
    const [dueDate, setDueDate] = useState("");
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const selectedClass = classrooms.find(classroom => classroom.id === selectedId) || null;
    const isOwner = !!user && selectedClass?.ownerId === user.uid;
    const assignableQuizzes = useMemo(() => quizzes.filter(quiz => quiz.visibility === "public"), [quizzes]);

    const reloadClassrooms = useCallback(async () => {
        if (!user) return [];
        const data = await getMyClassrooms(user.uid);
        setClassrooms(data);
        return data;
    }, [user]);

    useEffect(() => {
        if (!authLoading && !user) {
            setLoading(false);
            return;
        }
        if (!user) return;
        Promise.all([
            getMyClassrooms(user.uid),
            getUserQuizzes(user.uid, user.email)
        ]).then(([classData, quizData]) => {
            setClassrooms(classData);
            setQuizzes(quizData);
            setSelectedId(current => current || classData[0]?.id || "");
            setError("");
        }).catch(err => {
            console.error("Could not load classroom data:", err);
            setError(language === "vi" ? "Không thể tải dữ liệu lớp học." : "Could not load classroom data.");
        }).finally(() => setLoading(false));
    }, [user, authLoading, language]);

    useEffect(() => {
        if (!selectedClass || !user) {
            setMembers([]);
            setAssignments([]);
            setStudySessions([]);
            setSubmissions({});
            return;
        }
        Promise.all([
            getClassroomMembers(selectedClass.id),
            getClassAssignments(selectedClass.id),
            getClassStudySessions(selectedClass.id)
        ]).then(async ([memberData, assignmentData, studySessionData]) => {
            setMembers(memberData);
            setAssignments(assignmentData);
            setStudySessions(studySessionData);
            const submissionLists = await Promise.all(
                assignmentData.map(async assignment => ({
                    id: assignment.id,
                    submissions: await getAssignmentSubmissions(
                        assignment.id,
                        selectedClass.id,
                        selectedClass.ownerId === user.uid ? undefined : user.uid
                    )
                }))
            );
            setSubmissions(Object.fromEntries(submissionLists.map(item => [item.id, item.submissions])));
        }).catch(err => {
            console.error("Could not load class details:", err);
            setError(language === "vi" ? "Không thể tải thông tin chi tiết của lớp." : "Could not load class details.");
        });
    }, [selectedClass, user, language]);

    const handleCreateClass = async (event: FormEvent) => {
        event.preventDefault();
        if (!user || !classTitle.trim()) return;
        setBusy(true);
        try {
            const classroom = await createClassroom(user.uid, user.displayName || user.email || "Teacher", classTitle);
            const nextClasses = await reloadClassrooms();
            setSelectedId(classroom.id);
            setClassTitle("");
            toast.success(language === "vi" ? "Đã tạo lớp học." : "Class created.");
            if (!nextClasses.some(item => item.id === classroom.id)) setClassrooms([...nextClasses, classroom]);
        } catch (err) {
            console.error("Could not create class:", err);
            toast.error(language === "vi" ? "Không thể tạo lớp học. Vui lòng thử lại." : "Could not create class. Please try again.");
        } finally {
            setBusy(false);
        }
    };

    const handleJoinClass = async (event: FormEvent) => {
        event.preventDefault();
        if (!user || !joinCode.trim()) return;
        setBusy(true);
        try {
            await joinClassroom(joinCode, {
                uid: user.uid,
                displayName: user.displayName || user.email || "Student",
                email: user.email
            });
            const nextClasses = await reloadClassrooms();
            const joined = nextClasses.find(item => item.joinCode === joinCode.trim().toUpperCase());
            if (joined) setSelectedId(joined.id);
            setJoinCode("");
            toast.success(language === "vi" ? "Đã tham gia lớp học." : "Joined the class.");
        } catch (err) {
            console.error("Could not join class:", err);
            toast.error(language === "vi" ? "Mã lớp không hợp lệ hoặc không thể tham gia." : "Invalid join code or unable to join.");
        } finally {
            setBusy(false);
        }
    };

    const handleCreateAssignment = async (event: FormEvent) => {
        event.preventDefault();
        const selectedQuiz = quizzes.find(quiz => quiz.id === quizId);
        if (!selectedClass || !selectedQuiz) return;
        setBusy(true);
        try {
            await createClassAssignment(selectedClass, { id: selectedQuiz.id!, title: selectedQuiz.title }, assignmentTitle, dueDate);
            setAssignmentTitle("");
            setQuizId("");
            setDueDate("");
            setAssignments(await getClassAssignments(selectedClass.id));
            toast.success(language === "vi" ? "Đã giao bài cho lớp." : "Assignment created.");
        } catch (err) {
            console.error("Could not create assignment:", err);
            toast.error(language === "vi" ? "Không thể giao bài. Hãy kiểm tra quyền sở hữu lớp và thử lại." : "Could not create assignment. Check class permissions and try again.");
        } finally {
            setBusy(false);
        }
    };

    const handleStartQuizRoom = async (event: FormEvent) => {
        event.preventDefault();
        const selectedQuiz = assignableQuizzes.find(quiz => quiz.id === studyQuizId);
        if (!selectedClass || !selectedQuiz || !user || !isOwner) return;
        setBusy(true);
        try {
            await createQuizStudyRoom(
                selectedClass,
                { id: selectedQuiz.id!, title: selectedQuiz.title },
                user.displayName || user.email || (language === "vi" ? "Giáo viên" : "Teacher")
            );
            setStudyQuizId("");
            setStudySessions(await getClassStudySessions(selectedClass.id));
            toast.success(language === "vi" ? "Đã mở phòng trắc nghiệm cùng nhau." : "Quiz room started.");
        } catch (err) {
            console.error("Could not start quiz room:", err);
            toast.error(language === "vi" ? "Không thể mở phòng trắc nghiệm. Hãy thử lại." : "Could not start the quiz room. Please try again.");
        } finally {
            setBusy(false);
        }
    };

    const handleStartVoiceRoom = async () => {
        if (!selectedClass || !user || !isOwner) return;
        setBusy(true);
        try {
            await createVoiceStudyRoom(
                selectedClass,
                user.displayName || user.email || (language === "vi" ? "Giáo viên" : "Teacher")
            );
            setStudySessions(await getClassStudySessions(selectedClass.id));
            toast.success(language === "vi" ? "Đã mở phòng voice chat." : "Voice room started.");
        } catch (err) {
            console.error("Could not start voice room:", err);
            toast.error(language === "vi" ? "Không thể mở phòng voice chat. Hãy thử lại." : "Could not start the voice room. Please try again.");
        } finally {
            setBusy(false);
        }
    };

    const copyJoinCode = async () => {
        if (!selectedClass) return;
        try {
            await navigator.clipboard.writeText(selectedClass.joinCode);
            toast.success(language === "vi" ? "Đã sao chép mã lớp." : "Class code copied.");
        } catch (err) {
            console.error("Could not copy class code:", err);
            toast.error(language === "vi" ? "Không thể sao chép mã lớp." : "Could not copy class code.");
        }
    };

    const mySubmissions = useMemo(() => {
        if (!user) return {};
        return Object.fromEntries(Object.entries(submissions).map(([id, entries]) => [
            id,
            entries.find(entry => entry.userId === user.uid)
        ]));
    }, [submissions, user]);

    if (authLoading || loading) {
        return <div className="min-h-screen pt-32 text-center">{language === "vi" ? "Đang tải..." : "Loading..."}</div>;
    }

    return (
        <div className="min-h-screen bg-[rgb(var(--background))]">
            <Navbar />
            <main className="mx-auto max-w-7xl px-4 pb-20 pt-32 md:px-6">
                <header className="mb-8">
                    <div className="mb-2 flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                        <GraduationCap className="h-4 w-4" />
                        {language === "vi" ? "Không gian lớp học" : "Classroom workspace"}
                    </div>
                    <h1 className="text-3xl font-black md:text-4xl">{language === "vi" ? "Lớp học & bài tập" : "Classes & assignments"}</h1>
                    <p className="mt-2 text-[rgb(var(--muted-foreground))]">
                        {language === "vi" ? "Giáo viên giao bài, học viên theo dõi hạn nộp và tiến độ hoàn thành." : "Teachers assign quizzes; students track due dates and completion."}
                    </p>
                </header>

                {!user ? (
                    <Card className="mx-auto max-w-xl">
                        <CardContent className="p-8 text-center">
                            <Users className="mx-auto mb-4 h-10 w-10 text-sky-600" />
                            <h2 className="text-xl font-bold">{language === "vi" ? "Đăng nhập để sử dụng lớp học" : "Sign in to use classrooms"}</h2>
                            <Button className="mt-5" onClick={() => login()}>{language === "vi" ? "Đăng nhập với Google" : "Continue with Google"}</Button>
                        </CardContent>
                    </Card>
                ) : error ? (
                    <p role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-5 text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">{error}</p>
                ) : (
                    <div className="grid gap-6 lg:grid-cols-[300px_1fr]">
                        <aside className="space-y-5">
                            <Card>
                                <CardContent className="p-5">
                                    <h2 className="mb-4 font-bold">{language === "vi" ? "Lớp của bạn" : "Your classes"}</h2>
                                    <div className="space-y-2">
                                        {classrooms.map(classroom => (
                                            <button
                                                key={classroom.id}
                                                onClick={() => setSelectedId(classroom.id)}
                                                className={`w-full rounded-xl border p-3 text-left transition-colors ${selectedId === classroom.id ? "border-sky-500 bg-sky-50 dark:bg-sky-950/30" : "border-[rgb(var(--border))] hover:bg-[rgb(var(--secondary))]"}`}
                                            >
                                                <span className="block truncate font-semibold">{classroom.title}</span>
                                                <span className="text-xs text-[rgb(var(--muted-foreground))]">
                                                    {classroom.ownerId === user.uid ? (language === "vi" ? "Giáo viên" : "Teacher") : (language === "vi" ? "Học viên" : "Student")}
                                                </span>
                                            </button>
                                        ))}
                                        {classrooms.length === 0 && <p className="text-sm text-[rgb(var(--muted-foreground))]">{language === "vi" ? "Bạn chưa tham gia lớp nào." : "You have not joined a class yet."}</p>}
                                    </div>
                                </CardContent>
                            </Card>

                            <Card>
                                <CardContent className="p-5">
                                    <h2 className="mb-3 flex items-center gap-2 font-bold"><Plus className="h-4 w-4" />{language === "vi" ? "Tạo lớp" : "Create a class"}</h2>
                                    <form onSubmit={handleCreateClass} className="space-y-3">
                                        <input value={classTitle} onChange={event => setClassTitle(event.target.value)} required maxLength={80} placeholder={language === "vi" ? "Tên lớp học" : "Class name"} className="h-11 w-full rounded-xl border border-[rgb(var(--border))] bg-[rgb(var(--card))] px-3" />
                                        <Button disabled={busy || !classTitle.trim()} className="w-full">{language === "vi" ? "Tạo lớp" : "Create class"}</Button>
                                    </form>
                                </CardContent>
                            </Card>

                            <Card>
                                <CardContent className="p-5">
                                    <h2 className="mb-3 font-bold">{language === "vi" ? "Tham gia bằng mã" : "Join with a code"}</h2>
                                    <form onSubmit={handleJoinClass} className="space-y-3">
                                        <input value={joinCode} onChange={event => setJoinCode(event.target.value.toUpperCase())} required maxLength={12} placeholder="AB12CD34" className="h-11 w-full rounded-xl border border-[rgb(var(--border))] bg-[rgb(var(--card))] px-3 font-mono tracking-widest" />
                                        <Button variant="outline" disabled={busy || !joinCode.trim()} className="w-full">{language === "vi" ? "Tham gia lớp" : "Join class"}</Button>
                                    </form>
                                </CardContent>
                            </Card>
                        </aside>

                        <section className="space-y-6">
                            {!selectedClass ? (
                                <Card>
                                    <CardContent className="p-10 text-center">
                                        <BookOpen className="mx-auto mb-4 h-10 w-10 text-[rgb(var(--muted-foreground))]" />
                                        <h2 className="text-xl font-bold">{language === "vi" ? "Bắt đầu với lớp học của bạn" : "Get started with a class"}</h2>
                                        <p className="mt-2 text-sm text-[rgb(var(--muted-foreground))]">{language === "vi" ? "Tạo lớp mới với tư cách giáo viên hoặc nhập mã được chia sẻ." : "Create a class as a teacher or enter a code shared with you."}</p>
                                    </CardContent>
                                </Card>
                            ) : (
                                <>
                                    <Card>
                                        <CardContent className="flex flex-col gap-5 p-6 md:flex-row md:items-center md:justify-between">
                                            <div>
                                                <p className="text-sm text-[rgb(var(--muted-foreground))]">{isOwner ? (language === "vi" ? "Lớp do bạn quản lý" : "Class you manage") : (language === "vi" ? "Lớp học" : "Class")}</p>
                                                <h2 className="mt-1 text-2xl font-black">{selectedClass.title}</h2>
                                            </div>
                                            <div className="flex items-center gap-5">
                                                <div className="text-center">
                                                    <Users className="mx-auto h-5 w-5 text-sky-600" />
                                                    <span className="text-sm font-bold">{members.length}</span>
                                                </div>
                                                {isOwner && (
                                                    <button onClick={copyJoinCode} className="flex items-center gap-2 rounded-xl border border-[rgb(var(--border))] px-4 py-3 font-mono font-bold tracking-widest hover:bg-[rgb(var(--secondary))]">
                                                        {selectedClass.joinCode}<Clipboard className="h-4 w-4" />
                                                    </button>
                                                )}
                                            </div>
                                        </CardContent>
                                    </Card>

                                    {isOwner && (
                                        <Card>
                                            <CardContent className="p-6">
                                                <h3 className="mb-4 text-lg font-bold">{language === "vi" ? "Giao bài tập" : "Create an assignment"}</h3>
                                                <form onSubmit={handleCreateAssignment} className="grid gap-3 md:grid-cols-2">
                                                    <input value={assignmentTitle} onChange={event => setAssignmentTitle(event.target.value)} maxLength={100} placeholder={language === "vi" ? "Tên bài giao (không bắt buộc)" : "Assignment name (optional)"} className="h-11 rounded-xl border border-[rgb(var(--border))] bg-[rgb(var(--card))] px-3" />
                                                    <select required value={quizId} onChange={event => setQuizId(event.target.value)} className="h-11 rounded-xl border border-[rgb(var(--border))] bg-[rgb(var(--card))] px-3">
                                                        <option value="">{language === "vi" ? "Chọn bài trắc nghiệm" : "Choose a quiz"}</option>
                                                        {assignableQuizzes.map(quiz => <option key={quiz.id} value={quiz.id}>{quiz.title}</option>)}
                                                    </select>
                                                    <label className="text-sm text-[rgb(var(--muted-foreground))]">
                                                        {language === "vi" ? "Hạn nộp" : "Due date"}
                                                        <input type="datetime-local" value={dueDate} onChange={event => setDueDate(event.target.value)} className="mt-1 h-11 w-full rounded-xl border border-[rgb(var(--border))] bg-[rgb(var(--card))] px-3 text-[rgb(var(--foreground))]" />
                                                    </label>
                                                    <div className="flex items-end">
                                                        <Button disabled={busy || !quizId} className="w-full">{language === "vi" ? "Giao cho lớp" : "Assign to class"}</Button>
                                                    </div>
                                                </form>
                                            </CardContent>
                                        </Card>
                                    )}

                                    {isOwner && (
                                        <Card>
                                            <CardContent className="p-6">
                                                <h3 className="mb-4 text-lg font-bold">{language === "vi" ? "Phòng trắc nghiệm cùng nhau" : "Group quiz room"}</h3>
                                                <form onSubmit={handleStartQuizRoom} className="flex flex-col gap-3 sm:flex-row">
                                                    <select
                                                        required
                                                        value={studyQuizId}
                                                        onChange={event => setStudyQuizId(event.target.value)}
                                                        className="h-11 min-w-0 flex-1 rounded-xl border border-[rgb(var(--border))] bg-[rgb(var(--card))] px-3"
                                                    >
                                                        <option value="">{language === "vi" ? "Chọn bài để học cùng" : "Choose a quiz to study"}</option>
                                                        {assignableQuizzes.map(quiz => <option key={quiz.id} value={quiz.id}>{quiz.title}</option>)}
                                                    </select>
                                                    <Button disabled={busy || !studyQuizId} className="gap-2">
                                                        <Plus className="h-4 w-4" />{language === "vi" ? "Mở phòng trắc nghiệm" : "Start quiz room"}
                                                    </Button>
                                                </form>
                                                <p className="mt-2 text-sm text-[rgb(var(--muted-foreground))]">
                                                    {language === "vi" ? "Chỉ chủ phòng làm bài và điều khiển câu hỏi; các thành viên theo dõi tiến độ." : "Only the host answers and controls questions; members follow the progress."}
                                                </p>
                                            </CardContent>
                                        </Card>
                                    )}

                                    {isOwner && (
                                        <Card>
                                            <CardContent className="flex flex-col gap-3 p-6 sm:flex-row sm:items-center sm:justify-between">
                                                <div>
                                                    <h3 className="text-lg font-bold">{language === "vi" ? "Phòng voice chat cùng nhau" : "Group voice room"}</h3>
                                                    <p className="mt-1 text-sm text-[rgb(var(--muted-foreground))]">
                                                        {language === "vi" ? "Phòng trò chuyện bằng giọng nói riêng, không gắn với bài trắc nghiệm." : "A dedicated voice room, separate from any quiz."}
                                                    </p>
                                                </div>
                                                <Button onClick={() => void handleStartVoiceRoom()} disabled={busy} className="gap-2">
                                                    <Plus className="h-4 w-4" />{language === "vi" ? "Mở phòng voice" : "Start voice room"}
                                                </Button>
                                            </CardContent>
                                        </Card>
                                    )}

                                    <Card>
                                        <CardContent className="p-6">
                                            <h3 className="mb-4 text-lg font-bold">{language === "vi" ? "Các phòng đang mở và đã kết thúc" : "Study rooms"}</h3>
                                            {studySessions.length === 0 ? (
                                                <p className="text-sm text-[rgb(var(--muted-foreground))]">{language === "vi" ? "Chưa có buổi học nào." : "No study sessions yet."}</p>
                                            ) : (
                                                <div className="space-y-3">
                                                    {studySessions.map(session => (
                                                        <div key={session.id} className="flex flex-col gap-3 rounded-xl border border-[rgb(var(--border))] p-4 sm:flex-row sm:items-center sm:justify-between">
                                                            <div>
                                                                <p className="font-semibold">
                                                                    {session.roomTitle || session.quizTitle || (session.roomType === "voice" ? (language === "vi" ? "Phòng voice chat" : "Voice room") : (language === "vi" ? "Phòng trắc nghiệm" : "Quiz room"))}
                                                                </p>
                                                                <p className="text-sm text-[rgb(var(--muted-foreground))]">
                                                                    {session.roomType === "voice"
                                                                        ? (language === "vi" ? "Voice chat" : "Voice chat")
                                                                        : (language === "vi" ? "Trắc nghiệm" : "Quiz")}
                                                                    {" · "}
                                                                    {session.status === "active"
                                                                        ? (language === "vi" ? `Đang mở · Chủ phòng: ${session.ownerName}` : `Open · Host: ${session.ownerName}`)
                                                                        : (language === "vi" ? `Đã kết thúc · Chủ phòng: ${session.ownerName}` : `Ended · Host: ${session.ownerName}`)}
                                                                </p>
                                                            </div>
                                                            <Link href={`/classroom/study/${session.id}`}>
                                                                <Button variant="outline" className="gap-2">
                                                                    {session.status === "active"
                                                                        ? (session.roomType === "voice"
                                                                            ? (language === "vi" ? "Vào phòng voice" : "Join voice room")
                                                                            : (language === "vi" ? "Vào phòng trắc nghiệm" : "Join quiz room"))
                                                                        : (language === "vi" ? "Xem buổi học" : "View session")}
                                                                    <ArrowRight className="h-4 w-4" />
                                                                </Button>
                                                            </Link>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </CardContent>
                                    </Card>

                                    <Card>
                                        <CardContent className="p-6">
                                            <h3 className="mb-4 text-lg font-bold">{language === "vi" ? "Bài tập" : "Assignments"}</h3>
                                            {assignments.length === 0 ? (
                                                <p className="text-sm text-[rgb(var(--muted-foreground))]">{language === "vi" ? "Chưa có bài tập nào được giao." : "No assignments yet."}</p>
                                            ) : (
                                                <div className="space-y-4">
                                                    {assignments.map(assignment => {
                                                        const due = assignment.dueAt?.toDate() || null;
                                                        const isPastDue = !!due && due.getTime() < Date.now();
                                                        const assignmentSubmissions = submissions[assignment.id] || [];
                                                        const ownSubmission = mySubmissions[assignment.id];
                                                        return (
                                                            <div key={assignment.id} className="rounded-2xl border border-[rgb(var(--border))] p-4">
                                                                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                                                                    <div>
                                                                        <h4 className="font-bold">{assignment.title}</h4>
                                                                        <p className="mt-1 text-sm text-[rgb(var(--muted-foreground))]">{assignment.quizTitle}</p>
                                                                        <p className="mt-1 text-xs text-[rgb(var(--muted-foreground))]">
                                                                            {due ? `${language === "vi" ? "Hạn nộp" : "Due"}: ${due.toLocaleString(language === "vi" ? "vi-VN" : "en-US")}` : (language === "vi" ? "Không giới hạn thời gian" : "No due date")}
                                                                        </p>
                                                                    </div>
                                                                    <div className="flex items-center gap-3">
                                                                        {isOwner ? (
                                                                            <span className="text-sm font-semibold text-sky-700 dark:text-sky-300">
                                                                                {assignmentSubmissions.length}/{members.length} {language === "vi" ? "đã nộp" : "submitted"}
                                                                            </span>
                                                                        ) : ownSubmission ? (
                                                                            <span className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">
                                                                                {language === "vi" ? "Đã nộp" : "Submitted"}: {ownSubmission.score}/{ownSubmission.totalQuestions}
                                                                            </span>
                                                                        ) : (
                                                                            <span className="text-sm font-semibold text-amber-700 dark:text-amber-300">{language === "vi" ? "Chưa nộp" : "Not submitted"}</span>
                                                                        )}
                                                                        {isPastDue && !isOwner ? (
                                                                            <Button variant="outline" disabled>{language === "vi" ? "Đã quá hạn" : "Past due"}</Button>
                                                                        ) : (
                                                                            <Link href={isOwner
                                                                                ? `/courses/${assignment.quizId}`
                                                                                : `/courses/${assignment.quizId}?assignmentId=${assignment.id}`}>
                                                                                <Button variant="outline" className="gap-2">
                                                                                    {isOwner ? (language === "vi" ? "Xem bài" : "Open quiz") : (language === "vi" ? "Làm bài" : "Start")}
                                                                                    <ArrowRight className="h-4 w-4" />
                                                                                </Button>
                                                                            </Link>
                                                                        )}
                                                                    </div>
                                                                </div>
                                                                {isOwner && assignmentSubmissions.length > 0 && (
                                                                    <div className="mt-4 flex flex-wrap gap-2 border-t border-[rgb(var(--border))] pt-3">
                                                                        {assignmentSubmissions.map(submission => (
                                                                            <span key={submission.id} className="rounded-full bg-[rgb(var(--secondary))] px-3 py-1 text-xs">
                                                                                {submission.userName}: {submission.score}/{submission.totalQuestions}
                                                                            </span>
                                                                        ))}
                                                                    </div>
                                                                )}
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            )}
                                        </CardContent>
                                    </Card>

                                    <Card>
                                        <CardContent className="p-6">
                                            <h3 className="mb-4 text-lg font-bold">{language === "vi" ? "Thành viên" : "Members"}</h3>
                                            {members.length === 0 ? (
                                                <p className="text-sm text-[rgb(var(--muted-foreground))]">{language === "vi" ? "Chưa có học viên tham gia." : "No students have joined yet."}</p>
                                            ) : (
                                                <div className="grid gap-3 sm:grid-cols-2">
                                                    {members.map(member => (
                                                        <div key={member.id} className="rounded-xl border border-[rgb(var(--border))] p-3">
                                                            <p className="font-semibold">{member.displayName}</p>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </CardContent>
                                    </Card>
                                </>
                            )}
                        </section>
                    </div>
                )}
            </main>
        </div>
    );
}
