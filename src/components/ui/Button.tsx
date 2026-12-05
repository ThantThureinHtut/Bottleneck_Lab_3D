import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Icon, type IconName } from "./Icon";

type Variant = "primary" | "secondary" | "accent";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant };

export function Button({ children, variant = "primary", className = "", type = "button", ...rest }: ButtonProps) {
  return (
    <button className={`ui-button ui-button-${variant} ${className}`} type={type} {...rest}>
      {children}
    </button>
  );
}

export function IconButton({ icon, label, className = "", ...rest }: ButtonProps & { icon: IconName; label: string }) {
  return (
    <Button variant="secondary" {...rest} aria-label={label} title={label} className={`ui-icon-button ${className}`}>
      <Icon name={icon} size={18} />
    </Button>
  );
}

export function LinkButton({ href, children, variant = "primary", className = "" }: {
  href: string; children: ReactNode; variant?: Variant; className?: string;
}) {
  return <Link href={href} className={`ui-button ui-button-${variant} ${className}`}>{children}</Link>;
}
