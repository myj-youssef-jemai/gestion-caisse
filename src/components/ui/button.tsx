import { cn } from "@/lib/utils";
import type { ButtonHTMLAttributes } from "react";

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "sm" | "md" | "icon" | "icon-md";

const variants: Record<Variant, string> = {
  primary: "bg-primary text-primary-ink hover:opacity-90 shadow-soft",
  secondary: "bg-surface text-ink border border-line hover:bg-surface-2 shadow-soft",
  ghost: "text-ink-2 hover:bg-surface-2 hover:text-ink",
  danger: "bg-negative text-white hover:opacity-90 shadow-soft",
};

const sizes: Record<Size, string> = {
  sm: "h-8 px-3 text-[13px] gap-1.5",
  md: "h-9 px-3.5 text-sm gap-2",
  icon: "h-8 w-8 justify-center",
  "icon-md": "h-9 w-9 justify-center",
};

export function buttonClass(variant: Variant = "secondary", size: Size = "md", extra?: string) {
  return cn(
    "inline-flex items-center justify-center rounded-lg font-medium whitespace-nowrap transition-[background-color,opacity,color] duration-150",
    "cursor-pointer disabled:pointer-events-none disabled:opacity-50",
    variants[variant],
    sizes[size],
    extra,
  );
}

export function Button({
  variant = "secondary",
  size = "md",
  className,
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size }) {
  return <button type={type} className={buttonClass(variant, size, className)} {...props} />;
}
