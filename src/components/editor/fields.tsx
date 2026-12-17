"use client";

import * as React from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";

export function Field({
  label,
  hint,
  htmlFor,
  children,
  className,
}: {
  label: string;
  hint?: string;
  htmlFor?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint ? <p className="text-[11px] leading-snug text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

const HEX_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;

export function ColorField({
  label,
  value,
  onChange,
  id,
  disabled,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  id?: string;
  disabled?: boolean;
}) {
  const [text, setText] = React.useState(value);
  React.useEffect(() => setText(value), [value]);

  const pickerValue = /^#[0-9a-fA-F]{6}$/.test(value)
    ? value
    : /^#[0-9a-fA-F]{8}$/.test(value)
      ? value.slice(0, 7)
      : /^#[0-9a-fA-F]{3}$/.test(value)
        ? `#${value[1]}${value[1]}${value[2]}${value[2]}${value[3]}${value[3]}`
        : "#000000";

  return (
    <Field label={label} htmlFor={id}>
      <div className="flex items-center gap-2">
        <input
          type="color"
          value={pickerValue}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value.toUpperCase())}
          className="h-8 w-9 shrink-0 cursor-pointer rounded-md border border-input bg-transparent p-0.5 disabled:cursor-not-allowed disabled:opacity-50"
          aria-label={`${label} picker`}
        />
        <Input
          id={id}
          value={text}
          disabled={disabled}
          spellCheck={false}
          maxLength={9}
          className="h-8 font-mono text-xs uppercase"
          onChange={(event) => {
            const next = event.target.value.startsWith("#") ? event.target.value : `#${event.target.value}`;
            setText(next);
            if (HEX_RE.test(next)) onChange(next.toUpperCase());
          }}
          onBlur={() => setText(value)}
        />
      </div>
    </Field>
  );
}

export function NumberField({
  label,
  value,
  min,
  max,
  step = 1,
  unit,
  hint,
  onChange,
  id,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  hint?: string;
  onChange: (value: number) => void;
  id?: string;
}) {
  return (
    <Field label={unit ? `${label} (${unit})` : label} hint={hint} htmlFor={id}>
      <div className="flex items-center gap-3">
        <Slider
          value={Number.isFinite(value) ? value : min}
          min={min}
          max={max}
          step={step}
          onValueChange={onChange}
          aria-label={label}
        />
        <Input
          id={id}
          type="number"
          value={Number.isFinite(value) ? value : ""}
          min={min}
          max={max}
          step={step}
          onChange={(event) => {
            const next = Number(event.target.value);
            if (event.target.value !== "" && Number.isFinite(next) && next >= min && next <= max) onChange(next);
          }}
          className="h-8 w-[72px] shrink-0 px-2 font-mono text-xs"
        />
      </div>
    </Field>
  );
}

export function Row({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("grid grid-cols-1 gap-3 min-[480px]:grid-cols-2", className)}>{children}</div>;
}

export function SectionTitle({ children, description }: { children: React.ReactNode; description?: string }) {
  return (
    <div className="space-y-1">
      <h4 className="text-xs font-semibold text-muted-foreground">{children}</h4>
      {description ? <p className="text-xs text-muted-foreground">{description}</p> : null}
    </div>
  );
}
