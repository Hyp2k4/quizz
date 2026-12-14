import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Providers } from "./providers";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Monkey Quizzes",
  description: "Tạo quiz, luyện tập và theo dõi tiến độ học tập cùng Monkey Quizzes.",
  manifest: "/manifest.json",
  icons: {
    icon: [
      { url: "/lustio-logo-192.png", sizes: "192x192", type: "image/png" },
      { url: "/lustio-logo-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/lustio-logo-180.png", sizes: "180x180", type: "image/png" },
    ],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Monkey Quizzes",
  },
};

export const viewport = {
  themeColor: "#38bdf8",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: `
          (function() {
            try {
              var theme = localStorage.getItem('theme');
              var systemDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
              if (theme === 'dark' || (!theme && systemDark)) {
                document.documentElement.classList.add('dark');
              } else {
                document.documentElement.classList.remove('dark');
              }
              var tpl = localStorage.getItem('themeTemplate');
              var validThemes = ['lustio','anonymous','ocean','catppuccin','tokyo-night','nord','rose-pine','dracula','shadcn'];
              document.documentElement.dataset.themeTemplate = validThemes.indexOf(tpl) !== -1 ? tpl : 'lustio';
              var font = localStorage.getItem('fontFamily');
              if (font) document.documentElement.dataset.fontFamily = font;
            } catch (e) {}
          })();
        `}} />
      </head>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased relative`}
      >
        <Providers>
          {children}
        </Providers>
      </body>
    </html>
  );
}
