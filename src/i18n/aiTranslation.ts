"use client";

import type { Language } from "@/i18n/translations";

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
    return language === "en"
        ? interpolate(english, englishValues)
        : interpolate(vietnamese, vietnameseValues);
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
