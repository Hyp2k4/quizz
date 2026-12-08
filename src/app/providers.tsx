"use client";

import { LanguageProvider } from "@/contexts/LanguageContext";
import { AuthProvider } from "@/contexts/AuthContext";
import { Toaster } from "sonner";
import PageTransition from "@/components/layout/PageTransition";
import { ClassroomPresenceTracker } from "@/components/classroom/ClassroomPresenceTracker";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider>
      <LanguageProvider>
        <ClassroomPresenceTracker />
        <PageTransition>
            {children}
        </PageTransition>
        <Toaster position="top-center" richColors theme="system" />
      </LanguageProvider>
    </AuthProvider>
  );
}
