"use client";

import { useEffect, useState } from "react";
import { LanguageProvider } from "@/contexts/LanguageContext";
import { AuthProvider } from "@/contexts/AuthContext";
import { Toaster } from "sonner";
import PageTransition from "@/components/layout/PageTransition";
import { ClassroomPresenceTracker } from "@/components/classroom/ClassroomPresenceTracker";
import { SupportChatWidget } from "@/components/chat/SupportChatWidget";
import { MusicChatWidget } from "@/components/chat/MusicChatWidget";
import { AIChatWidget } from "@/components/chat/AIChatWidget";
import { MaintenanceGate } from "@/components/layout/MaintenanceGate";
import { SessionTimeoutGate } from "@/components/layout/SessionTimeoutGate";
import { GlobalAnnouncementToast } from "@/components/quiz/GlobalAnnouncementToast";
import { ThemeAtmosphere } from "@/components/ui/ThemeAtmosphere";
import { SiteFooter } from "@/components/layout/SiteFooter";

export function Providers({ children }: { children: React.ReactNode }) {
  const [toasterTheme, setToasterTheme] = useState<"light" | "dark">("light");

  useEffect(() => {
    const sync = () => {
      setToasterTheme(document.documentElement.classList.contains("dark") ? "dark" : "light");
    };
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);

  return (
    <AuthProvider>
      <LanguageProvider>
        <MaintenanceGate>
          <ThemeAtmosphere />
          <SessionTimeoutGate />
          <GlobalAnnouncementToast />
          <ClassroomPresenceTracker />
          <PageTransition>
              {children}
          </PageTransition>
          <SupportChatWidget />
          <MusicChatWidget />
          <AIChatWidget />
          <Toaster position="top-center" richColors theme={toasterTheme} />
        </MaintenanceGate>
        <SiteFooter />
      </LanguageProvider>
    </AuthProvider>
  );
}
