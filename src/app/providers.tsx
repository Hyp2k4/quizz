"use client";

import { LanguageProvider } from "@/contexts/LanguageContext";
import { AuthProvider } from "@/contexts/AuthContext";
import { Toaster } from "sonner";
import PageTransition from "@/components/layout/PageTransition";
import { ClassroomPresenceTracker } from "@/components/classroom/ClassroomPresenceTracker";
import { SupportChatWidget } from "@/components/chat/SupportChatWidget";
import { MusicChatWidget } from "@/components/chat/MusicChatWidget";
import { AIChatWidget } from "@/components/chat/AIChatWidget";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider>
      <LanguageProvider>
        <ClassroomPresenceTracker />
        <PageTransition>
            {children}
        </PageTransition>
        <SupportChatWidget />
        <MusicChatWidget />
        <AIChatWidget />
        <Toaster position="top-center" richColors theme="system" />
      </LanguageProvider>
    </AuthProvider>
  );
}
