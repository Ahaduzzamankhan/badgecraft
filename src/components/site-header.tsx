"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, Menu, Moon, Sun, X } from "lucide-react";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/editor", label: "Editor" },
  { href: "/explore", label: "Explore" },
  { href: "/providers", label: "Providers" },
  { href: "/docs", label: "Docs" },
  { href: "/dashboard", label: "Dashboard" },
  { href: "/settings", label: "Settings" },
];

export function LogoMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "flex h-[26px] items-stretch overflow-hidden rounded-[6px] ring-1 ring-white/25",
        className,
      )}
      aria-hidden="true"
    >
      <span className="flex items-center bg-[#151922] px-2 font-mono text-[11px] font-bold leading-none text-white">
        B
      </span>
      <span className="w-[8px] bg-[#149B6B]" />
    </span>
  );
}

export function SiteHeader() {
  const pathname = usePathname();
  const [open, setOpen] = React.useState(false);
  const [light, setLight] = React.useState(false);

  React.useEffect(() => {
    setLight(document.documentElement.classList.contains("light"));
  }, []);

  const toggleTheme = () => {
    const next = !light;
    document.documentElement.classList.toggle("light", next);
    try {
      window.localStorage.setItem("badgecraft-theme", next ? "light" : "dark");
    } catch {
      // storage unavailable: theme still applies for this session
    }
    setLight(next);
  };

  React.useEffect(() => {
    setOpen(false);
  }, [pathname]);

  React.useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  return (
    <header className="sticky top-0 z-40 border-b border-white/[.08] bg-black/75 backdrop-blur-xl">
      <div className="shell flex h-16 items-center justify-between gap-3">
        <Link href="/" className="flex min-w-0 items-center gap-2.5" aria-label="Badgecraft home">
          <LogoMark />
          <span className="text-[15px] font-semibold tracking-tight">Badgecraft</span>
          <span className="hidden rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2 py-0.5 text-[10px] font-medium text-emerald-300 lg:inline-flex">
            8 badges = 1 request
          </span>
        </Link>

        <nav className="hidden items-center gap-0.5 lg:flex" aria-label="Main navigation">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive(item.href) ? "page" : undefined}
              className={cn(
                "inline-flex min-h-9 items-center rounded-md px-2.5 py-1.5 text-[13px] text-white/55 transition-colors hover:bg-white/[.06] hover:text-white",
                isActive(item.href) && "bg-white/[.08] text-white",
              )}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            aria-pressed={light}
            aria-label={light ? "Switch to dark theme" : "Switch to light theme"}
            title={light ? "Dark theme" : "Light theme"}
            className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-white/10 bg-white/[.03] text-white/70 transition-colors hover:bg-white/[.08] hover:text-white"
          >
            {light ? <Moon className="h-[18px] w-[18px]" /> : <Sun className="h-[18px] w-[18px]" />}
          </button>
          <Link
            href="/editor"
            className="hidden h-9 items-center gap-1.5 rounded-md bg-white px-3.5 text-[13px] font-medium text-black transition-colors hover:bg-white/90 sm:inline-flex"
          >
            Open editor <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <button
            type="button"
            className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-white/10 bg-white/[.03] text-white/80 lg:hidden"
            aria-expanded={open}
            aria-controls="mobile-nav"
            aria-label={open ? "Close menu" : "Open menu"}
            onClick={() => setOpen((value) => !value)}
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {open ? (
        <nav id="mobile-nav" className="border-t border-white/[.06] lg:hidden" aria-label="Mobile navigation">
          <div className="shell space-y-1 py-3">
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive(item.href) ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center justify-between rounded-lg px-3 text-[15px] text-white/70 transition-colors hover:bg-white/[.06] hover:text-white",
                  isActive(item.href) && "bg-white/[.08] text-white",
                )}
              >
                {item.label}
                <ArrowRight className="h-4 w-4 text-white/30" />
              </Link>
            ))}
            <Link
              href="/editor?mode=row"
              className="mt-2 flex min-h-11 items-center justify-center gap-2 rounded-lg bg-emerald-400 px-3 text-[15px] font-semibold text-black transition-colors hover:bg-emerald-300"
            >
              Build a badge row <ArrowRight className="h-4 w-4" />
            </Link>
            <p className="px-3 pb-1 pt-2 text-xs text-white/40">
              Combine up to 20 badges into one URL — one request, one CDN cache entry.
            </p>
          </div>
        </nav>
      ) : null}
    </header>
  );
}
