import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";

// Shared action styling for both <button> and link-as-button. Every button in the
// shell performs a real action; there are no placeholder controls (docs/UX.md).
type Variant = "primary" | "secondary" | "accent";

const BASE =
  "inline-flex items-center justify-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 disabled:cursor-not-allowed disabled:opacity-50";
const VARIANT: Record<Variant, string> = {
  primary: "bg-sky-600 text-white hover:bg-sky-500",
  secondary: "border border-slate-600 bg-slate-800 text-slate-100 hover:bg-slate-700",
  // A quiet but distinct look for read-only diagnostics like Inspect, so the action
  // reads as a real button, not passive text.
  accent: "border border-sky-700/70 bg-sky-900/40 text-sky-100 hover:bg-sky-800/60",
};

export function Button({
  children,
  variant = "primary",
  className = "",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button className={`${BASE} ${VARIANT[variant]} ${className}`} {...rest}>
      {children}
    </button>
  );
}

export function LinkButton({
  href,
  children,
  variant = "primary",
  className = "",
}: {
  href: string;
  children: ReactNode;
  variant?: Variant;
  className?: string;
}) {
  return (
    <Link href={href} className={`${BASE} ${VARIANT[variant]} ${className}`}>
      {children}
    </Link>
  );
}
