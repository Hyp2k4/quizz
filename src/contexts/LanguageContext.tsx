"use client";

import React, { createContext, useContext, useState, useEffect, useSyncExternalStore } from "react";
import { translations, type Language } from "@/i18n/translations";
import { enableAIUITranslations, subscribeToAIUITranslations, translateDictionary } from "@/i18n/aiTranslation";

type TranslationType = typeof translations.en;

interface LanguageContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: TranslationType;
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

const LANGUAGE_CHANGE_EVENT = "app-language-change";
const getServerLanguage = (): Language => "vi";

function getStoredLanguage(): Language {
  if (typeof window === "undefined") return "vi";
  try {
    const saved = window.localStorage.getItem("app-language");
    return saved === "en" || saved === "vi" ? saved : "vi";
  } catch (error) {
    console.error("Could not read the saved language:", error);
    return "vi";
  }
}

function subscribeToLanguage(listener: () => void) {
  window.addEventListener(LANGUAGE_CHANGE_EVENT, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(LANGUAGE_CHANGE_EVENT, listener);
    window.removeEventListener("storage", listener);
  };
}

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const language = useSyncExternalStore(subscribeToLanguage, getStoredLanguage, getServerLanguage);
  const [, setTranslationVersion] = useState(0);

  useEffect(() => {
    return subscribeToAIUITranslations(() => {
      setTranslationVersion(version => version + 1);
    });
  }, []);

  useEffect(() => {
    enableAIUITranslations();
  }, []);

  const handleSetLanguage = (lang: Language) => {
    localStorage.setItem("app-language", lang);
    window.dispatchEvent(new Event(LANGUAGE_CHANGE_EVENT));
  };

  const value = {
    language,
    setLanguage: handleSetLanguage,
    t: translateDictionary(translations.en, translations.vi, language),
  };

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (context === undefined) {
    throw new Error("useLanguage must be used within a LanguageProvider");
  }
  return context;
}
