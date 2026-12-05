import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AppShell } from "../components/ui/AppShell";
import "./globals.css";

export const metadata: Metadata = {
  title: "Bottleneck Lab 3D",
  description:
    "Learn to build, repair and upgrade PCs in an interactive 3D workshop.",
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
