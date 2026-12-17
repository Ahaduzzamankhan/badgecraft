import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { LogoMark } from "@/components/site-header";

const COLUMNS: Array<{ title: string; links: Array<[string, string]> }> = [
  {
    title: "Product",
    links: [
      ["Editor", "/editor"],
      ["Badge rows", "/editor?mode=row"],
      ["Explore", "/explore"],
      ["Dashboard", "/dashboard"],
    ],
  },
  {
    title: "Developers",
    links: [
      ["Documentation", "/docs"],
      ["Providers", "/providers"],
      ["Settings", "/settings"],
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="mt-20 border-t border-white/[.08] sm:mt-28">
      <div className="shell grid gap-10 py-12 sm:py-16 md:grid-cols-[1.4fr_1fr_1fr]">
        <div className="max-w-sm space-y-3">
          <div className="flex items-center gap-2.5">
            <LogoMark />
            <span className="text-[15px] font-semibold tracking-tight">Badgecraft</span>
          </div>
          <p className="text-[13px] leading-relaxed text-white/45">
            Compact, polished SVG badges with live data. No embedded JavaScript, no extra servers —
            and a whole strip of badges in a single request.
          </p>
          <Link
            href="/editor?mode=row"
            className="inline-flex min-h-9 items-center gap-1.5 text-[13px] font-medium text-emerald-300 transition-colors hover:text-emerald-200"
          >
            Try a badge row <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {COLUMNS.map((column) => (
          <nav key={column.title} aria-label={column.title} className="space-y-3">
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/35">
              {column.title}
            </h3>
            <ul className="space-y-1">
              {column.links.map(([label, href]) => (
                <li key={href}>
                  <Link
                    href={href}
                    className="inline-flex min-h-8 items-center text-[13px] text-white/50 transition-colors hover:text-white"
                  >
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>

      <div className="border-t border-white/[.06]">
        <div className="shell flex flex-col items-center gap-1.5 py-5 text-center text-xs text-white/35 sm:flex-row sm:justify-between sm:text-left">
          <p>Icon glyphs from Lucide (ISC) and Simple Icons (CC0). Brand names belong to their owners.</p>
          <p className="font-mono text-[11px]">/api/v1/badge-row.svg</p>
        </div>
      </div>
    </footer>
  );
}
