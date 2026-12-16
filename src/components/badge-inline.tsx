import { renderBadge } from "@/lib/badge/renderer";
import type { BadgeConfig } from "@/lib/badge/types";
import { cn } from "@/lib/utils";

/** Render the real production SVG inline. Server component, no client JS needed. */
export function BadgeInline({ config, className }: { config: BadgeConfig; className?: string }) {
  const svg = renderBadge(config);
  return (
    <span
      className={cn("inline-block align-middle leading-none [&>svg]:block [&>svg]:h-auto [&>svg]:max-w-full", className)}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
