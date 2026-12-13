"use client";

import { useEffect, useState } from "react";
import { Heart } from "lucide-react";
import { toast } from "sonner";
import { translateUI } from "@/i18n/aiTranslation";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { Button } from "@/components/ui/Button";
import { Textarea } from "@/components/ui/Textarea";
import { getAppRating, saveAppRating } from "@/services/appRatingService";
import type { AppRatingStatus, AppReviewType } from "@/services/appRatingService";

export function AppReviewForm() {
    const { user, loading: authLoading, login } = useAuth();
    const { language } = useLanguage();
    const [rating, setRating] = useState(0);
    const [comment, setComment] = useState("");
    const [reviewType, setReviewType] = useState<AppReviewType>("learner");
    const [reviewStatus, setReviewStatus] = useState<AppRatingStatus | null>(null);
    const [loadingReview, setLoadingReview] = useState(false);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        let active = true;
        if (!user) {
            setRating(0);
            setComment("");
            setReviewType("learner");
            setReviewStatus(null);
            setLoadingReview(false);
            return () => {
                active = false;
            };
        }

        setLoadingReview(true);
        void getAppRating(user.uid)
            .then(review => {
                if (!active || !review) return;
                setRating(review.rating);
                setComment(review.comment);
                setReviewType(review.reviewType);
                setReviewStatus(review.status);
            })
            .catch(error => {
                console.error("Could not load your app review:", error);
                if (active) {
                    toast.error(translateUI(language, "Không tải được đánh giá của bạn.", "Could not load your review."));
                }
            })
            .finally(() => {
                if (active) setLoadingReview(false);
            });

        return () => {
            active = false;
        };
    }, [user, language]);

    const submitReview = async () => {
        if (!user) return;
        if (rating < 1) {
            toast.error(translateUI(language, "Hãy chọn từ 1 đến 5 trái tim.", "Please choose from 1 to 5 hearts."));
            return;
        }

        setSaving(true);
        try {
            await saveAppRating({
                userId: user.uid,
                userName: user.displayName || "Anonymous",
                rating,
                comment,
                reviewType,
                status: "pending",
            });
            setReviewStatus("pending");
            toast.success(translateUI(language, "Đã gửi đánh giá. Đánh giá sẽ hiển thị sau khi được duyệt.", "Review submitted. It will appear after approval."));
        } catch (error) {
            console.error("Could not submit app review:", error);
            toast.error(translateUI(language, "Không thể gửi đánh giá.", "Could not submit your review."));
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="mt-7 grid gap-5 rounded-2xl border border-[rgb(var(--border))] bg-[rgb(var(--background))]/80 p-5 sm:p-6 lg:grid-cols-[1fr_auto] lg:items-end">
            <div className="space-y-4">
                <div>
                    <h3 className="text-lg font-black">
                        {translateUI(language, "Chia sẻ cảm nhận của bạn", "Share your experience")}
                    </h3>
                    <p className="mt-1 text-sm text-[rgb(var(--muted-foreground))]">
                        {translateUI(language, "Đánh giá thật sẽ xuất hiện công khai sau khi admin duyệt.", "Real reviews appear publicly after admin approval.")}
                    </p>
                </div>

                {user ? (
                    <>
                        <div className="flex items-center gap-1">
                            {[1, 2, 3, 4, 5].map(value => (
                                <button
                                    key={value}
                                    type="button"
                                    aria-label={`${value} ${translateUI(language, "trái tim", "hearts")}`}
                                    disabled={loadingReview || saving}
                                    onClick={() => setRating(value)}
                                    className="rounded-lg p-1 transition-transform hover:scale-110 disabled:opacity-50"
                                >
                                    <Heart className={`h-7 w-7 ${value <= rating ? "fill-red-500 text-red-500" : "text-zinc-300 dark:text-zinc-600"}`} />
                                </button>
                            ))}
                        </div>

                        <label className="block space-y-1.5 text-sm font-bold">
                            <span>{translateUI(language, "Bạn đánh giá với vai trò", "I am reviewing as a")}</span>
                            <select
                                value={reviewType}
                                disabled={loadingReview || saving}
                                onChange={event => setReviewType(event.target.value as AppReviewType)}
                                className="w-full rounded-xl border border-[rgb(var(--border))] bg-[rgb(var(--card))] px-3 py-2"
                            >
                                <option value="learner">{translateUI(language, "Người học", "Learner")}</option>
                                <option value="quiz_creator">{translateUI(language, "Người tạo quiz", "Quiz creator")}</option>
                            </select>
                        </label>

                        <Textarea
                            value={comment}
                            onChange={event => setComment(event.target.value)}
                            maxLength={500}
                            disabled={loadingReview || saving}
                            placeholder={translateUI(language, "Viết nhận xét của bạn (không bắt buộc)...", "Write your review (optional)...")}
                            className="min-h-20"
                        />

                        {reviewStatus && (
                            <p className="text-xs font-semibold text-[rgb(var(--muted-foreground))]">
                                {reviewStatus === "approved"
                                    ? translateUI(language, "Review hiện đang được công khai. Nếu chỉnh sửa, review sẽ cần duyệt lại.", "Your review is public. Editing it will require approval again.")
                                    : reviewStatus === "rejected"
                                        ? translateUI(language, "Review chưa được duyệt. Bạn có thể chỉnh sửa rồi gửi lại.", "Your review was not approved. Edit it and submit again.")
                                        : translateUI(language, "Review đang chờ admin duyệt.", "Your review is waiting for admin approval.")}
                            </p>
                        )}
                    </>
                ) : authLoading ? (
                    <p className="text-sm font-semibold text-[rgb(var(--muted-foreground))]">
                        {translateUI(language, "Đang kiểm tra đăng nhập...", "Checking sign-in...")}
                    </p>
                ) : (
                    <p className="text-sm font-semibold text-[rgb(var(--muted-foreground))]">
                        {translateUI(language, "Đăng nhập để gửi đánh giá của bạn.", "Sign in to submit your review.")}
                    </p>
                )}
            </div>

            {user ? (
                <Button
                    type="button"
                    onClick={() => void submitReview()}
                    disabled={loadingReview || saving}
                    className="w-full rounded-xl px-6 lg:w-auto"
                >
                    {saving
                        ? translateUI(language, "Đang gửi...", "Submitting...")
                        : translateUI(language, "Gửi đánh giá", "Submit review")}
                </Button>
            ) : (
                <Button type="button" onClick={() => void login()} disabled={authLoading} className="w-full rounded-xl px-6 lg:w-auto">
                    {authLoading
                        ? translateUI(language, "Đang tải...", "Loading...")
                        : translateUI(language, "Đăng nhập để đánh giá", "Sign in to rate")}
                </Button>
            )}
        </div>
    );
}
