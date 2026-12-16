import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="mt-24 border-t border-white/[.08]">
      <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-12 sm:flex-row sm:items-start sm:justify-between sm:px-6">
        <div className="max-w-xs space-y-2.5">
          <div className="flex items-center gap-2">
            <span className="flex h-[20px] items-stretch overflow-hidden rounded-[4px] ring-1 ring-white/20">
              <span className="flex items-center bg-[#151922] px-1.5 font-mono text-[9px] font-bold leading-none text-white">
                B
              </span>
              <span className="w-[6px] bg-[#149B6B]" />
            </span>
            <span className="text-sm font-semibold tracking-tight">Badgecraft</span>
          </div>
          <p className="text-[13px] leading-relaxed text-white/45">
            Compact, polished SVG badges with live data. No embedded JavaScript, no extra servers.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-x-14 gap-y-2.5 text-[13px] sm:grid-cols-3">
          {[
            ["Editor", "/editor"],
            ["Explore", "/explore"],
            ["Providers", "/providers"],
            ["Docs", "/docs"],
            ["Dashboard", "/dashboard"],
            ["Settings", "/settings"],
          ].map(([label, href]) => (
            <Link key={href} href={href as string} className="text-white/45 transition-colors hover:text-white">
              {label}
            </Link>
          ))}
        </div>
      </div>
      <div className="border-t border-white/[.06] py-5 text-center text-xs text-white/35">
        Icon glyphs from Lucide (ISC) and Simple Icons (CC0). Brand names and logos belong to their owners.
      </div>
    </footer>
  );
}
