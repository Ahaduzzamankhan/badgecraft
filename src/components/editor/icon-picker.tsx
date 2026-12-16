"use client";

import * as React from "react";
import { Search, X } from "lucide-react";
import { renderIcon, resolveIconId, type IconListEntry } from "@/lib/badge/icons";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface IconPickerProps {
  icons: IconListEntry[];
  value: string | null | undefined;
  onChange: (id: string | null) => void;
}

export function IconPicker({ icons, value, onChange }: IconPickerProps) {
  const [query, setQuery] = React.useState("");
  const [group, setGroup] = React.useState<"all" | "stroke" | "brand">("all");
  const current = resolveIconId(value);

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return icons.filter((icon) => {
      if (group === "stroke" && icon.kind !== "stroke") return false;
      if (group === "brand" && icon.kind !== "fill") return false;
      if (q && !icon.id.includes(q)) return false;
      return true;
    });
  }, [icons, query, group]);

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search icons..."
            className="h-8 pl-8 text-xs"
            aria-label="Search icons"
          />
        </div>
        <div className="inline-flex rounded-md border border-border bg-secondary/50 p-0.5">
          {(["all", "stroke", "brand"] as const).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setGroup(option)}
              className={cn(
                "rounded px-2 py-1 text-[11px] capitalize text-muted-foreground transition-colors",
                group === option && "bg-background text-foreground",
              )}
            >
              {option}
            </button>
          ))}
        </div>
      </div>

      <div className="grid max-h-52 grid-cols-8 gap-1 overflow-y-auto rounded-lg border border-border bg-background/40 p-1.5 scrollbar-thin sm:grid-cols-10">
        <button
          type="button"
          title="No icon"
          aria-label="No icon"
          onClick={() => onChange(null)}
          className={cn(
            "flex h-9 items-center justify-center rounded-md border border-transparent text-muted-foreground transition-colors hover:bg-accent hover:text-foreground",
            !current && "border-primary/60 bg-primary/15 text-foreground",
          )}
        >
          <X className="h-4 w-4" />
        </button>
        {filtered.map((icon) => {
          const markup = renderIcon(icon.id, { x: 0, y: 0, size: 20, color: "currentColor" });
          return (
            <button
              key={icon.id}
              type="button"
              title={icon.id}
              aria-label={icon.id}
              aria-pressed={current === icon.id}
              onClick={() => onChange(icon.id)}
              className={cn(
                "flex h-9 items-center justify-center rounded-md border border-transparent text-foreground transition-colors hover:bg-accent",
                current === icon.id && "border-primary/60 bg-primary/15",
              )}
            >
              <svg
                viewBox="0 0 20 20"
                width="20"
                height="20"
                aria-hidden="true"
                dangerouslySetInnerHTML={{ __html: markup }}
              />
            </button>
          );
        })}
        {filtered.length === 0 ? (
          <div className="col-span-full py-4 text-center text-xs text-muted-foreground">No icons match.</div>
        ) : null}
      </div>
      <p className="text-[11px] text-muted-foreground">
        {current ? (
          <>
            Selected: <span className="font-mono text-foreground">{current}</span>
          </>
        ) : (
          "No icon selected."
        )}
      </p>
    </div>
  );
}
