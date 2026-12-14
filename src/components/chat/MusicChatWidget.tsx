"use client";
import { translateUI } from "@/i18n/aiTranslation";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import {
    ListMusic,
    MessageCircle,
    Music2,
    Pause,
    Play,
    Repeat,
    Repeat1,
    Send,
    SkipForward,
    Trash2,
    X,
} from "lucide-react";
import { motion } from "framer-motion";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import {
    createSoundCloudTrackId,
    deleteMusicTrack,
    extractSoundCloudUrl,
    extractYouTubeVideoId,
    getMusicTrackId,
    MusicTrack,
    saveMusicTrack,
    subscribeToMusicTracks,
} from "@/services/musicService";
import { LustioMascot } from "@/components/character/LustioMascot";

interface ConversationMessage {
    role: "user" | "bot";
    text: string;
}

type RepeatMode = "off" | "one" | "all";

interface YouTubePlayer {
    destroy: () => void;
    loadVideoById: (videoId: string) => void;
    pauseVideo: () => void;
    playVideo: () => void;
    seekTo: (seconds: number, allowSeekAhead: boolean) => void;
}

interface YouTubeStateEvent {
    data: number;
    target: YouTubePlayer;
}

interface YouTubeApi {
    Player: new (
        element: HTMLElement,
        options: {
            videoId: string;
            playerVars: { autoplay: number; controls: number; playsinline: number };
            events: { onStateChange: (event: YouTubeStateEvent) => void };
        }
    ) => YouTubePlayer;
    PlayerState: { ENDED: number };
}

interface SoundCloudPlayer {
    bind: (event: string, callback: () => void) => void;
    pause: () => void;
    play: () => void;
    seekTo: (milliseconds: number) => void;
}

interface SoundCloudApi {
    Widget: {
        (iframe: HTMLIFrameElement): SoundCloudPlayer;
        Events: { FINISH: string };
    };
}

let youtubeApiPromise: Promise<YouTubeApi> | null = null;
let soundCloudApiPromise: Promise<SoundCloudApi> | null = null;

const loadYouTubeApi = () => {
    if (window.YT?.Player) return Promise.resolve(window.YT);
    if (youtubeApiPromise) return youtubeApiPromise;

    youtubeApiPromise = new Promise<YouTubeApi>((resolve, reject) => {
        const previousReadyCallback = window.onYouTubeIframeAPIReady;
        window.onYouTubeIframeAPIReady = () => {
            previousReadyCallback?.();
            if (window.YT?.Player) {
                resolve(window.YT);
            } else {
                reject(new Error("YouTube player API did not initialize."));
            }
        };

        let script = document.querySelector<HTMLScriptElement>('script[src="https://www.youtube.com/iframe_api"]');
        if (!script) {
            script = document.createElement("script");
            script.src = "https://www.youtube.com/iframe_api";
            script.async = true;
            document.head.appendChild(script);
        }

        script.addEventListener("error", () => reject(new Error("Failed to load YouTube player API.")), { once: true });
    }).catch((loadError: Error) => {
        youtubeApiPromise = null;
        throw loadError;
    });

    return youtubeApiPromise;
};

const loadSoundCloudApi = () => {
    if (window.SC?.Widget) return Promise.resolve(window.SC);
    if (soundCloudApiPromise) return soundCloudApiPromise;

    soundCloudApiPromise = new Promise<SoundCloudApi>((resolve, reject) => {
        let script = document.querySelector<HTMLScriptElement>('script[src="https://w.soundcloud.com/player/api.js"]');
        if (!script) {
            script = document.createElement("script");
            script.src = "https://w.soundcloud.com/player/api.js";
            script.async = true;
            document.head.appendChild(script);
        }

        script.addEventListener("load", () => {
            if (window.SC?.Widget) {
                resolve(window.SC);
            } else {
                reject(new Error("SoundCloud player API did not initialize."));
            }
        }, { once: true });
        script.addEventListener("error", () => reject(new Error("Failed to load SoundCloud player API.")), { once: true });
    }).catch((loadError: Error) => {
        soundCloudApiPromise = null;
        throw loadError;
    });

    return soundCloudApiPromise;
};

const emptyTrackList: MusicTrack[] = [];

declare global {
    interface Window {
        YT?: YouTubeApi;
        onYouTubeIframeAPIReady?: () => void;
        SC?: SoundCloudApi;
    }
}

const initialMessages: ConversationMessage[] = [{
    role: "bot",
    text: "Chào bạn! Gửi link YouTube hoặc SoundCloud để phát/lưu nhạc. Lệnh: “phát [tên bài]”, “tạm dừng”, “bài tiếp theo”, “lặp một bài”, “lặp playlist”, “xóa [tên bài]”.",
}];

const getSoundCloudTitle = (url: string) => {
    const slug = new URL(url).pathname.split("/").filter(Boolean).pop();
    if (!slug) return "SoundCloud";
    try {
        return decodeURIComponent(slug).replace(/[-_]+/g, " ").slice(0, 100) || "SoundCloud";
    } catch {
        return "SoundCloud";
    }
};

export function MusicChatWidget() {
    const { user, loading, login } = useAuth();
    const { language } = useLanguage();
    const [isOpen, setIsOpen] = useState(false);
    const [activeTab, setActiveTab] = useState<"chat" | "playlist">("chat");
    const [playlist, setPlaylist] = useState<{ userId: string; tracks: MusicTrack[] }>({ userId: "", tracks: [] });
    const [activeTrack, setActiveTrack] = useState<MusicTrack | null>(null);
    const [repeatMode, setRepeatMode] = useState<RepeatMode>("off");
    const [messages, setMessages] = useState<ConversationMessage[]>(initialMessages);
    const [message, setMessage] = useState("");
    const [error, setError] = useState("");
    const playerContainerRef = useRef<HTMLDivElement>(null);
    const playerRef = useRef<YouTubePlayer | null>(null);
    const soundCloudPlayerRef = useRef<SoundCloudPlayer | null>(null);
    const tracksRef = useRef<MusicTrack[]>([]);
    const activeTrackRef = useRef<MusicTrack | null>(null);
    const repeatModeRef = useRef<RepeatMode>("off");
    const messagesEndRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!user) return;

        return subscribeToMusicTracks(
            user.uid,
            (nextTracks) => setPlaylist({ userId: user.uid, tracks: nextTracks }),
            (subscriptionError) => {
                console.error("Failed to load music playlist:", subscriptionError);
                setError(translateUI(language, "Không thể tải danh sách nhạc.", "Could not load your playlist."));
            }
        );
    }, [user, language]);

    const tracks = user && playlist.userId === user.uid ? playlist.tracks : emptyTrackList;

    useEffect(() => {
        tracksRef.current = tracks;
    }, [tracks]);

    useEffect(() => {
        activeTrackRef.current = activeTrack;
    }, [activeTrack]);

    useEffect(() => {
        repeatModeRef.current = repeatMode;
    }, [repeatMode]);

    const handleTrackFinished = useCallback((restart: () => void) => {
        const currentMode = repeatModeRef.current;
        if (currentMode === "one") {
            restart();
            return;
        }

        if (currentMode === "all" && tracksRef.current.length > 0) {
            const currentTrack = activeTrackRef.current;
            if (!currentTrack) return;
            const currentId = getMusicTrackId(currentTrack);
            const currentIndex = tracksRef.current.findIndex((track) => getMusicTrackId(track) === currentId);
            const nextTrack = tracksRef.current[(currentIndex + 1) % tracksRef.current.length];
            if (getMusicTrackId(nextTrack) === currentId) {
                restart();
            } else {
                setActiveTrack(nextTrack);
            }
        }
    }, []);

    useEffect(() => {
        if (!activeTrack) {
            playerRef.current?.destroy();
            playerRef.current = null;
            soundCloudPlayerRef.current = null;
            playerContainerRef.current?.replaceChildren();
            return;
        }

        let cancelled = false;
        if (activeTrack.provider === "soundcloud" && activeTrack.url) {
            playerRef.current?.destroy();
            playerRef.current = null;
            soundCloudPlayerRef.current = null;

            const container = playerContainerRef.current;
            if (!container) return;

            const iframe = document.createElement("iframe");
            iframe.src = `https://w.soundcloud.com/player/?url=${encodeURIComponent(activeTrack.url)}&auto_play=true&visual=false`;
            iframe.allow = "autoplay";
            iframe.title = `SoundCloud player: ${activeTrack.title}`;
            iframe.className = "h-full w-full border-0";
            container.replaceChildren(iframe);

            void loadSoundCloudApi()
                .then((soundCloud) => {
                    if (cancelled) return;
                    const player = soundCloud.Widget(iframe);
                    soundCloudPlayerRef.current = player;
                    player.bind(soundCloud.Widget.Events.FINISH, () => {
                        handleTrackFinished(() => {
                            player.seekTo(0);
                            player.play();
                        });
                    });
                })
                .catch((loadError: Error) => {
                    if (cancelled) return;
                    console.error("Failed to initialize SoundCloud player:", loadError);
                    setError(translateUI(language, "Không thể tải trình phát SoundCloud.", "Could not load the SoundCloud player."));
                });

            return () => {
                cancelled = true;
                if (soundCloudPlayerRef.current) soundCloudPlayerRef.current = null;
                iframe.remove();
            };
        }

        if (activeTrack.provider === "soundcloud") {
            console.error("Cannot initialize SoundCloud player without a valid track URL.");
            return;
        }

        soundCloudPlayerRef.current = null;
        playerContainerRef.current?.replaceChildren();
        const videoId = activeTrack.videoId;
        if (!videoId) {
            console.error("Cannot initialize YouTube player without a valid video ID.");
            return;
        }
        void loadYouTubeApi()
            .then((youtube) => {
                if (cancelled || !playerContainerRef.current) return;

                if (playerRef.current) {
                    playerRef.current.loadVideoById(videoId);
                    return;
                }

                playerRef.current = new youtube.Player(playerContainerRef.current, {
                    videoId,
                    playerVars: { autoplay: 1, controls: 1, playsinline: 1 },
                    events: {
                        onStateChange: ({ data, target }) => {
                            if (data !== youtube.PlayerState.ENDED) return;
                            handleTrackFinished(() => {
                                target.seekTo(0, true);
                                target.playVideo();
                            });
                        }
                    },
                });
            })
            .catch((loadError: Error) => {
                console.error("Failed to initialize YouTube player:", loadError);
                setError(translateUI(language, "Không thể tải trình phát YouTube.", "Could not load the YouTube player."));
            });

        return () => {
            cancelled = true;
        };
    }, [activeTrack, handleTrackFinished, language]);

    useEffect(() => {
        if (isOpen && activeTab === "chat") {
            messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
        }
    }, [messages, isOpen, activeTab]);

    const addMessage = (nextMessage: ConversationMessage) => {
        setMessages((current) => [...current, nextMessage]);
    };

    const playTrack = (track: MusicTrack) => {
        setActiveTrack(track);
        setError("");
    };

    const handleCommand = async (rawMessage: string) => {
        if (!user) {
            addMessage({ role: "bot", text: "Đăng nhập để lưu và cá nhân hóa danh sách nhạc của bạn nhé." });
            return;
        }

        const input = rawMessage.trim();
        const musicUrl = input.match(/https?:\/\/\S+/i)?.[0]?.replace(/[),.!?]+$/, "");

        if (musicUrl) {
            const videoId = extractYouTubeVideoId(musicUrl);
            const soundCloudUrl = extractSoundCloudUrl(musicUrl);
            if (!videoId && !soundCloudUrl) {
                addMessage({ role: "bot", text: "Link chưa hợp lệ. Hãy gửi link video YouTube hoặc SoundCloud." });
                return;
            }

            const title = input
                .slice(0, input.indexOf(musicUrl))
                .replace(/^\s*(thêm|lưu|phát|play|add|save)\s*/i, "")
                .replace(/[\s|:–-]+$/, "")
                .trim();
            let track: MusicTrack;
            if (soundCloudUrl) {
                track = {
                    trackId: createSoundCloudTrackId(soundCloudUrl),
                    provider: "soundcloud",
                    url: soundCloudUrl,
                    title: title || getSoundCloudTitle(soundCloudUrl),
                };
            } else if (videoId) {
                track = {
                    trackId: videoId,
                    provider: "youtube",
                    videoId,
                    title: title || `YouTube ${videoId}`,
                };
            } else {
                addMessage({ role: "bot", text: "Link chưa hợp lệ. Hãy gửi link video YouTube hoặc SoundCloud." });
                return;
            }
            const saveOnly = /^\s*(thêm|lưu|add|save)\b/i.test(input);

            try {
                await saveMusicTrack(user.uid, track);
                if (!saveOnly) playTrack(track);
                addMessage({
                    role: "bot",
                    text: saveOnly ? `Đã lưu “${track.title}” vào playlist của bạn.` : `Đang phát “${track.title}” và đã lưu vào playlist.`,
                });
            } catch (saveError) {
                console.error("Failed to save music track:", saveError);
                setError("Không thể lưu bài nhạc. Vui lòng thử lại.");
            }
            return;
        }

        const normalized = input.toLocaleLowerCase("vi");
        if (/^(lặp một bài|lặp bài hiện tại|repeat one)\b/.test(normalized)) {
            setRepeatMode("one");
            addMessage({ role: "bot", text: "Đã bật lặp lại bài hiện tại." });
            return;
        }

        if (/^(lặp playlist|lặp tất cả|repeat all)\b/.test(normalized)) {
            setRepeatMode("all");
            addMessage({ role: "bot", text: "Đã bật lặp toàn bộ playlist." });
            return;
        }

        if (/^(tắt lặp|không lặp|repeat off)\b/.test(normalized)) {
            setRepeatMode("off");
            addMessage({ role: "bot", text: "Đã tắt chế độ lặp." });
            return;
        }

        if (/^(tạm dừng|dừng|pause)\b/.test(normalized)) {
            if (activeTrack?.provider === "soundcloud") soundCloudPlayerRef.current?.pause();
            else playerRef.current?.pauseVideo();
            addMessage({ role: "bot", text: activeTrack ? "Đã gửi lệnh tạm dừng." : "Chưa có bài nào đang phát." });
            return;
        }

        if (/^(bài tiếp theo|tiếp theo|next)\b/.test(normalized)) {
            if (tracks.length === 0) {
                addMessage({ role: "bot", text: "Playlist của bạn đang trống. Gửi link YouTube hoặc SoundCloud để thêm nhạc nhé." });
                return;
            }
            const currentIndex = tracks.findIndex((track) => getMusicTrackId(track) === (activeTrack ? getMusicTrackId(activeTrack) : ""));
            const nextTrack = tracks[(currentIndex + 1 + tracks.length) % tracks.length];
            playTrack(nextTrack);
            addMessage({ role: "bot", text: `Đang phát “${nextTrack.title}”.` });
            return;
        }

        if (/^(xóa|bỏ|remove|delete)\s+/i.test(input)) {
            const titleQuery = input.replace(/^(xóa|bỏ|remove|delete)\s+/i, "").trim().toLocaleLowerCase("vi");
            const track = tracks.find((item) => item.title.toLocaleLowerCase("vi").includes(titleQuery));
            if (!track) {
                addMessage({ role: "bot", text: "Không tìm thấy bài đó trong playlist của bạn." });
                return;
            }

            try {
                const trackId = getMusicTrackId(track);
                await deleteMusicTrack(user.uid, trackId);
                if (activeTrack && getMusicTrackId(activeTrack) === trackId) setActiveTrack(null);
                addMessage({ role: "bot", text: `Đã xóa “${track.title}” khỏi playlist.` });
            } catch (deleteError) {
                console.error("Failed to delete music track:", deleteError);
                setError("Không thể xóa bài nhạc. Vui lòng thử lại.");
            }
            return;
        }

        if (/^(phát|mở|play)(\s|$)/i.test(input)) {
            const titleQuery = input.replace(/^(phát|mở|play)\s*/i, "").trim().toLocaleLowerCase("vi");
            const track = titleQuery
                ? tracks.find((item) => item.title.toLocaleLowerCase("vi").includes(titleQuery))
                : tracks[0];
            if (!track) {
                addMessage({ role: "bot", text: "Chưa tìm thấy bài trong playlist. Gửi link YouTube hoặc SoundCloud để phát hoặc lưu bài nhé." });
                return;
            }
            playTrack(track);
            addMessage({ role: "bot", text: `Đang phát “${track.title}”.` });
            return;
        }

        if (/^(playlist|danh sách|nhạc của tôi)\b/.test(normalized)) {
            addMessage({
                role: "bot",
                text: tracks.length ? `Playlist cá nhân của bạn có ${tracks.length} bài. Mở tab “Playlist” để xem.` : "Playlist của bạn đang trống. Gửi link YouTube hoặc SoundCloud để bắt đầu thêm nhạc nhé.",
            });
            return;
        }

        addMessage({ role: "bot", text: "Mình có thể phát link YouTube hoặc SoundCloud, phát bài đã lưu, tạm dừng, chuyển bài, lặp một bài/playlist hoặc xóa bài. Gửi link để bắt đầu nhé." });
    };

    const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const submittedMessage = message.trim();
        if (!submittedMessage) return;

        setMessage("");
        setError("");
        addMessage({ role: "user", text: submittedMessage });
        await handleCommand(submittedMessage);
    };

    const handleDeleteTrack = async (track: MusicTrack) => {
        if (!user) return;
        try {
            const trackId = getMusicTrackId(track);
            await deleteMusicTrack(user.uid, trackId);
            if (activeTrack && getMusicTrackId(activeTrack) === trackId) setActiveTrack(null);
            setError("");
        } catch (deleteError) {
            console.error("Failed to delete music track:", deleteError);
            setError("Không thể xóa bài nhạc. Vui lòng thử lại.");
        }
    };

    return (
        <div className="fixed bottom-6 left-6 z-50 flex flex-col items-start">
            <motion.section
                initial={false}
                animate={isOpen
                    ? { opacity: 1, y: 0, scale: 1 }
                    : { opacity: 0, y: 20, scale: 0.96 }}
                transition={{ duration: 0.18 }}
                aria-label={translateUI(language, "Chatbot phát nhạc", "Music chatbot")}
                aria-hidden={!isOpen}
                className={`absolute bottom-16 left-0 flex h-[min(680px,calc(100vh-110px))] w-[380px] max-w-[calc(100vw-32px)] flex-col overflow-hidden rounded-2xl border-2 border-[rgba(var(--border),0.3)] bg-[rgb(var(--card))] shadow-[0_6px_0_rgba(var(--shadow-rgb),0.14),0_20px_44px_rgba(var(--shadow-rgb),0.24)] ${isOpen ? "" : "pointer-events-none"}`}
            >
                        <div className="flex items-center justify-between border-b-2 border-[rgba(var(--border),0.26)] bg-violet-700 p-4 text-white">
                            <div className="flex items-center gap-3">
                                <div className="flex h-12 w-12 items-center justify-center rounded-xl border-2 border-white/70 bg-white/15">
                                    <LustioMascot className="h-11 w-11" mood="music" />
                                </div>
                                <div>
                                    <h2 className="font-bold">{translateUI(language, "Bạn đồng hành âm nhạc", "Music companion")}</h2>
                                    <p className="text-xs text-white/80">{user ? (translateUI(language, "Playlist riêng của bạn", "Your personal playlist")) : (translateUI(language, "Đăng nhập để lưu playlist", "Sign in to save your playlist"))}</p>
                                </div>
                            </div>
                            <Button variant="ghost" size="icon" aria-label="Close music chatbot" onClick={() => setIsOpen(false)} className="h-8 w-8 rounded-full p-0 text-white hover:bg-white/20">
                                <X className="h-5 w-5" />
                            </Button>
                        </div>

                        <div className="flex border-b border-zinc-200 dark:border-zinc-800">
                            <button onClick={() => setActiveTab("chat")} className={`flex flex-1 items-center justify-center gap-2 p-3 text-sm font-semibold ${activeTab === "chat" ? "border-b-2 border-violet-500 text-violet-600 dark:text-violet-300" : "text-zinc-500"}`}>
                                <MessageCircle className="h-4 w-4" /> {translateUI(language, "Chat", "Chat")}
                            </button>
                            <button onClick={() => setActiveTab("playlist")} className={`flex flex-1 items-center justify-center gap-2 p-3 text-sm font-semibold ${activeTab === "playlist" ? "border-b-2 border-violet-500 text-violet-600 dark:text-violet-300" : "text-zinc-500"}`}>
                                <ListMusic className="h-4 w-4" /> {translateUI(language, "Playlist ({__AI_UI_0__})", "Playlist ({__AI_UI_0__})", [(tracks.length)], [(tracks.length)])}
                            </button>
                        </div>

                        {activeTrack && (
                            <div className="border-b border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-950">
                                <div className="mb-2 flex items-center justify-between gap-2">
                                    <div className="min-w-0">
                                        <div className="flex items-center gap-2 text-sm font-medium">
                                            <Music2 className="h-4 w-4 shrink-0 text-violet-500" />
                                            <span className="truncate">{activeTrack.title}</span>
                                        </div>
                                        <p className="pl-6 text-[11px] text-zinc-500">
                                            {repeatMode === "one" ? "Lặp bài hiện tại" : repeatMode === "all" ? "Lặp playlist" : "Không lặp"}
                                        </p>
                                    </div>
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        aria-label={repeatMode === "off" ? "Bật lặp một bài" : repeatMode === "one" ? "Bật lặp playlist" : "Tắt lặp"}
                                        title={repeatMode === "off" ? "Không lặp" : repeatMode === "one" ? "Lặp một bài" : "Lặp playlist"}
                                        onClick={() => setRepeatMode((current) => current === "off" ? "one" : current === "one" ? "all" : "off")}
                                        className={`h-8 w-8 shrink-0 ${repeatMode === "off" ? "text-zinc-500" : "text-violet-600 dark:text-violet-300"}`}
                                    >
                                        {repeatMode === "one" ? <Repeat1 className="h-4 w-4" /> : <Repeat className="h-4 w-4" />}
                                    </Button>
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        aria-label={translateUI(language, "Tạm dừng", "Pause")}
                                        onClick={() => {
                                            if (activeTrack.provider === "soundcloud") soundCloudPlayerRef.current?.pause();
                                            else playerRef.current?.pauseVideo();
                                        }}
                                        className="h-8 w-8 shrink-0"
                                    >
                                        <Pause className="h-4 w-4" />
                                    </Button>
                                </div>
                                <div ref={playerContainerRef} className="aspect-video w-full overflow-hidden rounded-xl bg-black" />
                            </div>
                        )}

                        {loading ? (
                            <div className="flex flex-1 items-center justify-center text-sm text-zinc-500">Loading...</div>
                        ) : !user ? (
                            <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
                                <Music2 className="h-10 w-10 text-violet-500" />
                                <p className="text-sm text-zinc-600 dark:text-zinc-300">{translateUI(language, "Đăng nhập để tạo playlist nhạc riêng và dùng chatbot.", "Sign in to create your personal playlist and use the chatbot.")}</p>
                                <Button onClick={() => void login()}>{translateUI(language, "Đăng nhập Google", "Sign in with Google")}</Button>
                            </div>
                        ) : activeTab === "chat" ? (
                            <>
                                <div className="flex-1 space-y-3 overflow-y-auto bg-zinc-50 p-4 dark:bg-zinc-950">
                                    {messages.map((item, index) => (
                                        <div key={`${index}-${item.role}`} className={`flex ${item.role === "user" ? "justify-end" : "justify-start"}`}>
                                            <p className={`max-w-[88%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm ${item.role === "user" ? "rounded-br-sm bg-violet-600 text-white" : "rounded-bl-sm border border-zinc-200 bg-white text-zinc-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"}`}>
                                                {item.text}
                                            </p>
                                        </div>
                                    ))}
                                    <div ref={messagesEndRef} />
                                </div>
                                <form onSubmit={handleSubmit} className="flex gap-2 border-t border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900">
                                    <Input
                                        value={message}
                                        onChange={(event) => setMessage(event.target.value)}
                                        placeholder={translateUI(language, "Gửi link YouTube/SoundCloud hoặc lệnh...", "YouTube/SoundCloud link or command...")}
                                        aria-label={translateUI(language, "Tin nhắn cho chatbot nhạc", "Message the music chatbot")}
                                        className="min-w-0 rounded-full bg-zinc-100 dark:bg-zinc-800"
                                    />
                                    <Button type="submit" size="icon" aria-label={translateUI(language, "Gửi tin nhắn", "Send message")} disabled={!message.trim()} className="h-11 w-11 shrink-0 rounded-full bg-violet-600 text-white hover:bg-violet-700">
                                        <Send className="h-4 w-4" />
                                    </Button>
                                </form>
                            </>
                        ) : (
                            <div className="flex-1 space-y-2 overflow-y-auto p-3">
                                {tracks.length === 0 ? (
                                    <div className="px-3 py-8 text-center text-sm text-zinc-500">{translateUI(language, "Playlist đang trống. Gửi link YouTube hoặc SoundCloud trong tab Chat để thêm nhạc.", "Your playlist is empty. Send a YouTube or SoundCloud link in Chat to add music.")}</div>
                                ) : tracks.map((track) => (
                                    <div key={getMusicTrackId(track)} className="flex items-center gap-2 rounded-xl border border-zinc-200 p-2 dark:border-zinc-800">
                                        <button onClick={() => playTrack(track)} className="flex min-w-0 flex-1 items-center gap-2 text-left">
                                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-violet-100 text-violet-600 dark:bg-violet-950 dark:text-violet-300">
                                                {activeTrack && getMusicTrackId(activeTrack) === getMusicTrackId(track) ? <Music2 className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                                            </span>
                                            <span className="truncate text-sm font-medium">{track.title}</span>
                                        </button>
                                        <Button variant="ghost" size="icon" aria-label={`${translateUI(language, "Xóa", "Remove")} ${track.title}`} onClick={() => void handleDeleteTrack(track)} className="h-8 w-8 shrink-0 text-zinc-500 hover:text-red-500">
                                            <Trash2 className="h-4 w-4" />
                                        </Button>
                                    </div>
                                ))}
                                {tracks.length > 0 && (
                                    <Button variant="outline" onClick={() => void handleCommand("bài tiếp theo")} className="mt-2 w-full">
                                        <SkipForward className="mr-2 h-4 w-4" /> {translateUI(language, "Phát bài tiếp theo", "Play next")}
                                    </Button>
                                )}
                            </div>
                        )}

                        {error && <p role="alert" className="border-t border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-200">{error}</p>}
            </motion.section>

            <motion.button
                type="button"
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={() => setIsOpen((open) => !open)}
                aria-label={isOpen
                    ? translateUI(language, "Đóng chatbot nhạc", "Close music chatbot")
                    : translateUI(language, "Mở chatbot nhạc", "Open music chatbot")}
                aria-expanded={isOpen}
                className="floating-fab relative flex h-16 w-16 items-center justify-center overflow-hidden bg-violet-700 p-1 text-white hover:bg-violet-600"
            >
                {isOpen ? <X className="h-6 w-6" /> : <LustioMascot className="h-14 w-14" mood="music" />}
            </motion.button>
        </div>
    );
}
