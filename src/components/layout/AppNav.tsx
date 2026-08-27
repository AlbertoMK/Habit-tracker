"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { Text } from "@/components/ui/Text";
import { cn } from "@/lib/cn";
import { useTheme } from "./ThemeProvider";
import type { IconId } from "@/lib/icons";

interface NavLink {
  href: string;
  label: string;
  icon: IconId;
}

const LINKS: NavLink[] = [
  { href: "/hoy", label: "Hoy", icon: "home" },
  { href: "/objetivos", label: "Objetivos", icon: "target" },
  { href: "/estadisticas", label: "Estadísticas", icon: "chart" },
  { href: "/ajustes", label: "Ajustes", icon: "gear" },
];

/**
 * Primary navigation. Renders as a top bar on wide screens (landscape laptops/monitors) and a
 * fixed bottom bar on small portrait screens (requirement 9.4), so the core views are always
 * one tap away. Includes the light/dark theme toggle (requirement 8bis.1).
 */
export function AppNav() {
  const pathname = usePathname();
  const { theme, toggleTheme } = useTheme();

  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  return (
    <>
      {/* Top bar (sm and up). */}
      <header className="sticky top-0 z-30 hidden border-b border-border bg-surface-elevated/90 backdrop-blur sm:block">
        <nav className="mx-auto flex max-w-5xl items-center gap-lg px-lg py-md">
          <Link href="/hoy" className="flex items-center gap-sm">
            <Icon id="fire" size={24} className="text-accent" />
            <Text variant="title">Hábitos</Text>
          </Link>
          <div className="flex flex-1 items-center gap-xs">
            {LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className={cn(
                  "flex items-center gap-xs rounded-lg px-md py-sm text-sm font-bold transition-colors",
                  isActive(link.href)
                    ? "bg-accent-soft text-accent"
                    : "text-text-secondary hover:bg-surface-sunken hover:text-text-primary",
                )}
              >
                <Icon id={link.icon} size={18} />
                {link.label}
              </Link>
            ))}
          </div>
          <button
            type="button"
            aria-label={theme === "dark" ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
            onClick={toggleTheme}
            className="rounded-full p-sm text-text-secondary transition-colors hover:bg-surface-sunken hover:text-text-primary"
          >
            <Icon id={theme === "dark" ? "sun" : "moon"} size={20} />
          </button>
        </nav>
      </header>

      {/* Bottom bar (mobile). */}
      <nav className="fixed inset-x-0 bottom-0 z-30 flex border-t border-border bg-surface-elevated sm:hidden">
        {LINKS.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className={cn(
              "flex flex-1 flex-col items-center gap-xs py-sm text-xs font-medium transition-colors",
              isActive(link.href) ? "text-accent" : "text-text-secondary",
            )}
          >
            <Icon id={link.icon} size={22} />
            {link.label}
          </Link>
        ))}
        <button
          type="button"
          aria-label={theme === "dark" ? "Modo claro" : "Modo oscuro"}
          onClick={toggleTheme}
          className="flex flex-1 flex-col items-center gap-xs py-sm text-xs font-medium text-text-secondary"
        >
          <Icon id={theme === "dark" ? "sun" : "moon"} size={22} />
          Tema
        </button>
      </nav>
    </>
  );
}
