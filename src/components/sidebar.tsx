"use client";

import { ArrowLeftRight, BookOpen, ChartPie, DatabaseBackup, KeyRound, LogOut, Tags, TrendingUp } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { logout } from "@/app/login/actions";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Logo } from "./logo";
import { MadeByMeyji } from "./meyji";
import { ThemeToggle } from "./theme-toggle";

type NavItem = { href: string; label: string; full?: string; icon: typeof ChartPie };

const NAV: NavItem[] = [
  { href: "/", label: "Statistiques", icon: ChartPie },
  { href: "/categories", label: "Catégories", icon: Tags },
  { href: "/transactions", label: "Transactions", icon: ArrowLeftRight },
  { href: "/revenues", label: "Revenus", icon: TrendingUp },
  { href: "/guide", label: "Guide", full: "Guide d'utilisation", icon: BookOpen },
];

/** Avec les sauvegardes : « Sauvegardes » juste après Revenus. */
const NAV_WITH_BACKUPS: NavItem[] = [
  ...NAV.slice(0, 4),
  { href: "/backups", label: "Sauvegardes", icon: DatabaseBackup },
  NAV[4],
];

const iconBtn = "rounded-lg p-2 text-ink-3 hover:bg-surface-2 hover:text-ink";

function AccountActions() {
  return (
    <>
      <Link href="/password" className={iconBtn} title="Modifier le mot de passe" aria-label="Modifier le mot de passe">
        <KeyRound size={17} />
      </Link>
      <ThemeToggle />
      <form action={logout}>
        <button type="submit" className={iconBtn} title="Se déconnecter" aria-label="Se déconnecter">
          <LogOut size={17} />
        </button>
      </form>
    </>
  );
}

export function Sidebar({
  username,
  role,
  balance,
  backups = false,
}: {
  username: string;
  role: "ADMIN" | "USER";
  balance: number;
  /** Afficher la page Sauvegardes (BACKUP_DIR défini). */
  backups?: boolean;
}) {
  const pathname = usePathname();
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  return (
    <>
      <aside className="sticky top-0 z-30 border-b border-line bg-surface/90 backdrop-blur lg:h-screen lg:w-64 lg:shrink-0 lg:border-r lg:border-b-0">
        <div className="flex h-full flex-col gap-4 px-4 py-3 lg:py-6">
          <div className="flex items-center justify-between gap-3 lg:px-2">
            <div className="flex items-center gap-2.5">
              <Logo />
              <span className="text-[15px] font-semibold tracking-tight">Dépenses</span>
            </div>
            <div className="flex items-center gap-0.5 lg:hidden">
              {/* Mobile : la barre du bas garde 5 onglets (6 ne tiennent pas sur 320 px) ; Sauvegardes est ici. */}
              {backups && (
                <Link
                  href="/backups"
                  className={cn(iconBtn, isActive("/backups") && "bg-surface-2 text-ink")}
                  title="Sauvegardes"
                  aria-label="Sauvegardes"
                  aria-current={isActive("/backups") ? "page" : undefined}
                >
                  <DatabaseBackup size={17} />
                </Link>
              )}
              <AccountActions />
            </div>
          </div>

          <div className="hidden rounded-xl border border-line bg-surface-2/60 px-4 py-3 lg:block">
            <p className="text-xs font-medium text-ink-3">Solde global</p>
            <p className={cn("tabular mt-1 text-lg font-semibold", balance < 0 ? "text-negative" : "text-ink")}>
              {formatMoney(balance)}
            </p>
            <p className="mt-0.5 text-xs text-ink-3">Revenus − dépenses</p>
          </div>

          <nav className="hidden lg:flex lg:flex-col lg:gap-1">
            {(backups ? NAV_WITH_BACKUPS : NAV).map(({ href, label, full, icon: Icon }) => (
              <Link
                key={href}
                href={href}
                className={cn(
                  "flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors",
                  isActive(href)
                    ? "bg-surface-3/70 font-medium text-ink"
                    : "text-ink-2 hover:bg-surface-2 hover:text-ink",
                )}
              >
                <Icon size={17} className={isActive(href) ? "text-ink" : "text-ink-3"} />
                {full ?? label}
              </Link>
            ))}
          </nav>

          <div className="mt-auto hidden flex-col gap-2 border-t border-line pt-4 lg:flex">
            <div className="flex items-center justify-between gap-2 px-1">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-ink">{username}</p>
                <p className="text-xs text-ink-3">{role === "ADMIN" ? "Administrateur" : "Utilisateur"}</p>
              </div>
              <div className="flex items-center">
                <AccountActions />
              </div>
            </div>
            <MadeByMeyji className="mt-2 border-t border-line pt-3" />
          </div>
        </div>
      </aside>

      {/* Mobile : barre flottante en bas, l'onglet actif affiche son libellé. */}
      <nav
        aria-label="Navigation principale"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:hidden"
      >
        <div className="pointer-events-auto flex items-center gap-1 rounded-full border border-line bg-surface/90 p-1.5 shadow-pop backdrop-blur">
          {NAV.map(({ href, label, icon: Icon }) => {
            const active = isActive(href);
            return (
              <Link
                key={href}
                href={href}
                aria-label={label}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-11 items-center justify-center gap-2 rounded-full text-sm font-medium transition-colors",
                  active ? "bg-primary px-4 text-primary-ink" : "w-11 text-ink-3 hover:bg-surface-2 hover:text-ink",
                )}
              >
                <Icon size={19} />
                {active && <span className="max-[359px]:hidden">{label}</span>}
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
