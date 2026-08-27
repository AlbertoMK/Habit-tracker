import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { ThemeProvider, THEME_INIT_SCRIPT } from "@/components/layout/ThemeProvider";
import { AppNav } from "@/components/layout/AppNav";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Habit Tracker",
  description: "Seguimiento de hábitos, simple y satisfactorio.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es"
      // `suppressHydrationWarning` because THEME_INIT_SCRIPT sets the
      // `data-theme` attribute (and palette vars) before React hydrates.
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        {/* Applies the persisted theme + palette before first paint (no FOUC). */}
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col">
        <ThemeProvider>
          <AppNav />
          <main className="mx-auto w-full max-w-5xl flex-1 px-md py-lg pb-24 sm:px-lg sm:pb-lg">
            {children}
          </main>
        </ThemeProvider>
      </body>
    </html>
  );
}
