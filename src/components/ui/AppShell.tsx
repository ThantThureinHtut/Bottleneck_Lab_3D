import type { ReactNode } from "react";
import Link from "next/link";
import { MainNav } from "./MainNav";
import { demoTickets } from "./mock-shell-data";
import { SessionProgress } from "../../features/shared/SessionProgress";
import { ToastProvider } from "./Toast";

// One persistent shell for every route (docs/UX.md: "Use one shell"). The header
// carries the current ticket and XP; the body renders the active route. A skip link
// and a single <main> landmark keep keyboard and screen-reader navigation sound.
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <ToastProvider>
    <div className="flex min-h-screen flex-col bg-slate-900 text-slate-100">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-sky-600 focus:px-3 focus:py-2 focus:text-sm"
      >
        Skip to main content
      </a>
      <header className="border-b border-slate-800 bg-slate-900/80">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <Link href="/" className="text-sm font-semibold tracking-tight text-white">
            Bottleneck Lab 3D
          </Link>
          <MainNav />
          <SessionProgress tickets={demoTickets} />
        </div>
      </header>
      <main id="main" className="mx-auto w-full max-w-7xl flex-1 px-4 py-6">
        {children}
      </main>
    </div>
    </ToastProvider>
  );
}
