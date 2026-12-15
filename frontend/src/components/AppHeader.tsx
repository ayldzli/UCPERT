"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarRange, ChevronDown, LogOut, Trash2 } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { homePath } from "@/lib/routes";
import type { Role } from "@/lib/types";
import Card from "@/components/Card";
import LanguageSwitch from "@/components/LanguageSwitch";
import DeleteAccountDialog from "@/components/DeleteAccountDialog";
import { useT } from "@/lib/i18n";

const tabs = [
  { href: "/planner", label: "Course planner" },
  { href: "/courses", label: "Courses" },
  { href: "/upload", label: "Curriculum" },
];

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

/**
 * The app name. Logged in, it links straight to the user's start page so a
 * click never waits on the "/" redirect page; logged out, it goes to "/".
 */
function Logo({ role }: { role?: Role }) {
  const t = useT();
  return (
    <Link href={role ? homePath(role) : "/"} className="flex items-center gap-3">
      <span className="bg-primary flex size-10 items-center justify-center rounded-xl text-white">
        <CalendarRange aria-hidden="true" className="size-5" />
      </span>
      <span className="leading-tight">
        <span className="block text-base">UCPERT</span>
        <span className="text-muted block text-[10px] tracking-wide uppercase">
          {t("Plan your semester")}
        </span>
      </span>
    </Link>
  );
}

export default function AppHeader() {
  const t = useT();
  const { user, loading, logout } = useAuth();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  return (
    // <header> = the page's banner landmark, so the logo and account menu are inside a landmark too.
    <header className="print:hidden">
      <Card className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center justify-between lg:contents">
          <Logo role={user?.role} />

          <div className="flex items-center gap-1 lg:order-3">
            <LanguageSwitch />
            {user ? (
              <div className="relative">
                <button
                  type="button"
                  aria-haspopup="menu"
                  aria-expanded={menuOpen}
                  onClick={() => setMenuOpen((open) => !open)}
                  className="flex min-h-11 items-center gap-2 rounded-xl px-1 text-sm"
                >
                  <span
                    aria-hidden="true"
                    className="bg-primary-soft text-primary flex size-9 items-center justify-center rounded-full text-xs"
                  >
                    {initials(user.full_name)}
                  </span>
                  <span className="max-w-32 truncate">{user.full_name}</span>
                  <ChevronDown aria-hidden="true" className="text-muted size-4" />
                </button>
                {menuOpen && (
                  <div
                    role="menu"
                    className="border-border bg-card absolute right-0 z-10 mt-2 w-44 rounded-xl border p-1 shadow-sm"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        void logout();
                      }}
                      className="hover:bg-page flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-sm"
                    >
                      <LogOut aria-hidden="true" className="size-4" />
                      {t("Log out")}
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        setDeleting(true);
                      }}
                      className="text-conflict hover:bg-page flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-sm"
                    >
                      <Trash2 aria-hidden="true" className="size-4" />
                      {t("Delete account")}
                    </button>
                  </div>
                )}
              </div>
            ) : (
              !loading &&
              pathname !== "/login" && (
                <Link
                  href="/login"
                  className="border-border hover:bg-page inline-flex min-h-11 items-center rounded-xl border px-4 text-sm font-medium"
                >
                  {t("Log in")}
                </Link>
              )
            )}
          </div>
        </div>

        {user && (
          <nav aria-label={t("Main")} className="flex flex-wrap gap-2 lg:order-2">
            {tabs.map((tab) => {
              const active = pathname === tab.href || pathname.startsWith(`${tab.href}/`);
              return (
                <Link
                  key={tab.href}
                  href={tab.href}
                  aria-current={active ? "page" : undefined}
                  className={`inline-flex min-h-11 items-center rounded-xl border px-4 text-sm ${
                    active
                      ? "border-primary bg-primary-soft text-primary font-medium"
                      : "border-border bg-card text-muted hover:bg-page"
                  }`}
                >
                  {t(tab.label)}
                </Link>
              );
            })}
          </nav>
        )}
        {deleting && <DeleteAccountDialog onClose={() => setDeleting(false)} />}
      </Card>
    </header>
  );
}
