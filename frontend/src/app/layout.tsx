import type { Metadata } from "next";
import "./globals.css";
import { UserSwitcher } from "@/components/UserSwitcher";
import { TeamSwitcher } from "@/components/TeamSwitcher";
import { ThemeToggle } from "@/components/ThemeToggle";
import Link from "next/link";
import { Activity } from "lucide-react";

export const metadata: Metadata = {
  title: "Altri L10 Meeting & Execution Platform",
  description: "Ninety.io EOS Edition Core Loop Platform",
};

const themeInitScript = `
(function(){
  try {
    var s = localStorage.getItem("color-scheme");
    var m = document.querySelector('meta[name="color-scheme"]');
    if (m) m.setAttribute("content", s || "light dark");
    var dark = s ? s === "dark" : window.matchMedia("(prefers-color-scheme: dark)").matches;
    if (dark) document.documentElement.classList.add("dark");
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <meta name="color-scheme" content="light dark" />
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 flex flex-col transition-colors">
        {/* Global Navigation Header */}
        <header className="sticky top-0 z-40 w-full border-b border-slate-200 bg-white/95 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/95">
          <div className="max-w-7xl mx-auto flex flex-wrap min-h-14 items-center justify-between gap-3 px-4 py-2 sm:px-6">
            <div className="flex flex-wrap items-center gap-3 sm:gap-6">
              <Link href="/" className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-sm">
                  <Activity className="h-4 w-4" />
                </div>
                <div className="flex flex-col">
                  <span className="font-black text-sm tracking-tight text-slate-900 dark:text-white">ALTRI // EOS</span>
                  <span className="text-[10px] text-slate-400 font-mono -mt-1">L10 EXECUTION</span>
                </div>
              </Link>
              <TeamSwitcher />
            </div>

            <div className="flex items-center gap-2.5">
              <ThemeToggle />
              <UserSwitcher />
            </div>
          </div>
        </header>

        {/* Main Workspace Body */}
        <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6">
          {children}
        </main>
      </body>
    </html>
  );
}
