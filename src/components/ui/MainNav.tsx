"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

// Primary menu: Job Board / Catalog / Reports (docs/UX.md). The active route is
// marked with aria-current so it is announced, not signalled by colour alone.
const LINKS = [
  { href: "/", label: "Job Board" },
  { href: "/catalog", label: "Catalog" },
  { href: "/report", label: "Reports" },
] as const;

function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function MainNav() {
  const pathname = usePathname() ?? "/";
  return (
    <nav aria-label="Primary">
      <ul className="flex items-center gap-1">
        {LINKS.map((link) => {
          const active = isActive(pathname, link.href);
          return (
            <li key={link.href}>
              <Link
                href={link.href}
                aria-current={active ? "page" : undefined}
                className={`inline-block rounded-md px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 ${
                  active
                    ? "bg-slate-700 text-white"
                    : "text-slate-300 hover:bg-slate-800 hover:text-white"
                }`}
              >
                {link.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
