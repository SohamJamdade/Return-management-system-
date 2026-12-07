import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "ReturnDesk — Returns & Replacement Operations",
  description: "Server-enforced returns and replacement management desk",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-zinc-950 text-zinc-100 antialiased selection:bg-emerald-500/25 selection:text-emerald-200">
        {/* Subtle top ambient glow */}
        <div className="pointer-events-none fixed inset-x-0 top-0 -z-10 h-64 bg-gradient-to-b from-emerald-500/[0.04] via-zinc-950/0 to-transparent" />

        <header className="sticky top-0 z-40 border-b border-zinc-800/80 bg-zinc-950/80 backdrop-blur-md">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
            <Link href="/" className="group flex items-center gap-2.5">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/10 shadow-inner shadow-emerald-500/10 transition group-hover:border-emerald-400/50">
                <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]" />
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-sm font-semibold tracking-tight text-zinc-100">
                  ReturnDesk
                </span>
                <span className="hidden rounded border border-zinc-800 bg-zinc-900 px-1.5 py-0.5 font-mono text-[10px] font-medium text-zinc-400 sm:inline-block">
                  OPS
                </span>
              </div>
            </Link>

            <div className="flex items-center gap-3">
              <span className="hidden items-center gap-1.5 text-xs text-zinc-400 sm:flex">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                Live Queue
              </span>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">{children}</main>
      </body>
    </html>
  );
}