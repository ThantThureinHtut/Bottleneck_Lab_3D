"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "./Icon";

const links = [
  { href: "/", label: "Job Board", icon: "jobs" },
  { href: "/catalog", label: "Catalog", icon: "boxes" },
  { href: "/report", label: "Reports", icon: "report" },
] as const;

export function MainNav() {
  const pathname = usePathname() ?? "/";
  return (
    <nav aria-label="Primary">
      <ul className="site-nav">
        {links.map(({ href, label, icon }) => {
          const active = href === "/" ? pathname === href || pathname.startsWith("/lab/") : pathname.startsWith(href);
          return <li key={href}><Link href={href} aria-current={active ? (pathname === href ? "page" : "location") : undefined}
            className="nav-link"><Icon name={icon} size={16} />{label}</Link></li>;
        })}
      </ul>
    </nav>
  );
}
