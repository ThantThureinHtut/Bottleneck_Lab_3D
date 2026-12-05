import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AppShell } from "../components/ui/AppShell";
import "./globals.css";

export const metadata: Metadata = {
  title: "Bottleneck Lab 3D",
  description:
    "Desktop-first PC service-centre game shell: accept jobs, build, repair and upgrade.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
