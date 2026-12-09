"use client";

import { toast } from "sonner";
import type { Language } from "@/i18n/translations";

const STORAGE_KEY = "ai-ui-translations-vi-v1";
const BATCH_SIZE = 40;
const MAX_BATCH_TEXT_LENGTH = 7000;
const cache = new Map<string, string>();
const pending = new Set<string>();
const failed = new Set<string>();
const subscribers = new Set<() => void>();

let cacheLoaded = false;
let enabled = false;
let flushScheduled = false;
let requestInProgress = false;
let errorToastShown = false;

function notifySubscribers() {
    subscribers.forEach(subscriber => subscriber());
}

function loadCache() {
    if (cacheLoaded || typeof window === "undefined") return;
    cacheLoaded = true;

    try {
        const stored = window.localStorage.getItem(STORAGE_KEY);
        if (!stored) return;

        const parsed: unknown = JSON.parse(stored);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return;

        Object.entries(parsed).forEach(([source, translated]) => {
            if (typeof translated === "string" && translated.trim()) {
                cache.set(source, translated);
            }
        });
    } catch (error) {
        console.error("Could not load cached UI translations:", error);
    }
}

function persistCache() {
    if (typeof window === "undefined") return;
    try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(cache)));
    } catch (error) {
        console.error("Could not save cached UI translations:", error);
    }
}

function scheduleFlush() {
    if (!enabled || flushScheduled || requestInProgress || pending.size === 0) return;
    flushScheduled = true;
    window.setTimeout(() => {
        flushScheduled = false;
        void flushPendingTranslations();
    }, 250);
}

async function flushPendingTranslations() {
    if (!enabled || requestInProgress || pending.size === 0) return;

    const sources: string[] = [];
    let batchLength = 0;
    for (const source of pending) {
        if (sources.length === BATCH_SIZE || batchLength + source.length > MAX_BATCH_TEXT_LENGTH) break;
        sources.push(source);
        batchLength += source.length;
    }
    sources.forEach(source => pending.delete(source));
    requestInProgress = true;

    try {
        const response = await fetch("/api/ui-translate", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ texts: sources }),
            cache: "no-store",
        });
        if (!response.ok) {
            throw new Error(`UI translation request failed with status ${response.status}`);
        }

        const body: unknown = await response.json();
        if (!body || typeof body !== "object" || !Array.isArray((body as { translations?: unknown }).translations)) {
            throw new Error("UI translation response has an invalid format");
        }

        let changed = false;
        for (const item of (body as { translations: unknown[] }).translations) {
            if (!item || typeof item !== "object") continue;
            const result = item as { index?: unknown; text?: unknown };
            if (
                typeof result.index !== "number"
                || !Number.isInteger(result.index)
                || result.index < 0
                || result.index >= sources.length
                || typeof result.text !== "string"
                || !result.text.trim()
            ) {
                continue;
            }

            cache.set(sources[result.index], result.text.trim());
            changed = true;
        }

        sources.forEach(source => {
            if (!cache.has(source)) failed.add(source);
        });

        if (changed) {
            persistCache();
            notifySubscribers();
        }
    } catch (error) {
        sources.forEach(source => failed.add(source));
        console.error("AI UI translation failed:", error);
        if (!errorToastShown) {
            errorToastShown = true;
            toast.error("AI translation unavailable / Không thể dịch bằng AI; using built-in translations / tiếp tục dùng bản dịch có sẵn.");
        }
    } finally {
        requestInProgress = false;
        scheduleFlush();
    }
}

export function enableAIUITranslations() {
    loadCache();
    enabled = true;
    notifySubscribers();
    scheduleFlush();
}

export function subscribeToAIUITranslations(subscriber: () => void) {
    subscribers.add(subscriber);
    return () => {
        subscribers.delete(subscriber);
    };
}

function interpolate(template: string, values: readonly unknown[]): string {
    return values.reduce<string>(
        (result, value, index) => result.split(`{__AI_UI_${index}__}`).join(String(value ?? "")),
        template
    );
}

export function translateUI(
    language: string,
    vietnamese: string,
    english: string,
    vietnameseValues: readonly unknown[] = [],
    englishValues: readonly unknown[] = []
): string {
    if (language === "en") return interpolate(english, englishValues);

    const translated = cache.get(english);
    if (!translated && english.trim() && english.trim() !== vietnamese.trim() && enabled && !failed.has(english)) {
        pending.add(english);
        scheduleFlush();
    }

    return interpolate(translated || vietnamese, vietnameseValues);
}

export function translateDictionary<T>(english: T, vietnamese: T, language: Language): T {
    if (typeof english === "string" && typeof vietnamese === "string") {
        return translateUI(language, vietnamese, english) as T;
    }

    if (
        english
        && vietnamese
        && typeof english === "object"
        && typeof vietnamese === "object"
        && !Array.isArray(english)
        && !Array.isArray(vietnamese)
    ) {
        const translated: Record<string, unknown> = {};
        const englishValues = english as Record<string, unknown>;
        const vietnameseValues = vietnamese as Record<string, unknown>;
        Object.keys(englishValues).forEach(key => {
            translated[key] = translateDictionary(englishValues[key], vietnameseValues[key], language);
        });
        return translated as T;
    }

    return language === "en" ? english : vietnamese;
}
