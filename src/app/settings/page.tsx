import type { Metadata } from "next";
import { SettingsForm } from "@/components/settings/settings-form";

export const metadata: Metadata = {
  title: "Settings",
  description: "Workspace token, editor defaults and public base URL.",
};

export default function SettingsPage() {
  return (
    <div className="shell max-w-3xl py-10 sm:py-14">
      <header className="mb-8">
        <p className="eyebrow">Preferences</p>
        <h1 className="mt-3 text-balance text-[clamp(1.9rem,5vw,2.75rem)] font-semibold leading-tight tracking-tight">Settings</h1>
        <p className="mt-2 text-sm text-white/50">Local workspace identity and editor defaults.</p>
      </header>
      <SettingsForm />
    </div>
  );
}
