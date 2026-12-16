"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/editor", label: "Editor" },
  { href: "/explore", label: "Explore" },
  { href: "/providers", label: "Providers" },
  { href: "/docs", label: "Docs" },
  { href: "/dashboard", label: "Dashboard" },
  { href: "/settings", label: "Settings" },
];

export function SiteHeader() {
  const pathname = usePathname();
  return (
    <header className="sticky top-0 z-40 border-b border-white/[.08] bg-black/70 backdrop-blur-xl">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-7">
          <Link href="/" className="flex items-center gap-2" aria-label="Badgecraft home">
            <span className="flex h-[22px] items-stretch overflow-hidden rounded-[5px] ring-1 ring-white/20">
              <span className="flex items-center bg-[#151922] px-1.5 font-mono text-[10px] font-bold leading-none text-white">
                B
              </span>
              <span className="w-[7px] bg-[#149B6B]" />
            </span>
            <span className="text-[15px] font-semibold tracking-tight">Badgecraft</span>
          </Link>
          <nav className="hidden items-center gap-0.5 md:flex" aria-label="Main navigation">
            {NAV.map((item) => {
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "rounded-md px-2.5 py-1.5 text-[13px] text-white/55 transition-colors hover:bg-white/[.06] hover:text-white",
                    active && "bg-white/[.08] text-white",
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Link
            href="/docs"
            className="hidden h-8 items-center rounded-md px-3 text-[13px] text-white/60 transition-colors hover:bg-white/[.06] hover:text-white sm:inline-flex"
          >
            Docs
          </Link>
          <Link
            href="/editor"
            className="inline-flex h-8 items-center gap-1 rounded-md bg-white px-3.5 text-[13px] font-medium text-black transition-colors hover:bg-white/90"
          >
            Open editor
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
      <nav
        className="flex items-center gap-1 overflow-x-auto border-t border-white/[.06] px-4 py-1.5 md:hidden"
        aria-label="Mobile navigation"
      >
        {NAV.map((item) => {
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "shrink-0 rounded-md px-2.5 py-1 text-xs text-white/50 transition-colors hover:text-white",
                active && "bg-white/[.08] text-white",
              )}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
