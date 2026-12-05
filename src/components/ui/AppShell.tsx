import type { ReactNode } from "react";
import Link from "next/link";
import { MainNav } from "./MainNav";
import { demoTickets } from "./mock-shell-data";
import { SessionProgress } from "../../features/shared/SessionProgress";
import { Icon } from "./Icon";
import { ToastProvider } from "./Toast";

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <ToastProvider>
      <div className="site-frame">
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 ui-button ui-button-primary">
          Skip to main content
        </a>
        <header className="site-header">
          <div className="site-top">
            <Link href="/" className="site-brand">
              <span className="brand-mark"><Icon name="chip" /></span>
              Bottleneck Lab 3D
            </Link>
            <MainNav />
            <SessionProgress tickets={demoTickets} />
          </div>
        </header>
        <main id="main" className="site-main">{children}</main>
      </div>
    </ToastProvider>
  );
}
