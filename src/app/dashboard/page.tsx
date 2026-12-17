import type { Metadata } from "next";
import { Dashboard } from "@/components/dashboard/dashboard";

export const metadata: Metadata = {
  title: "Dashboard",
  description: "Manage saved badges, live URLs, webhooks and API usage.",
};

export default function DashboardPage() {
  return (
    <div className="shell py-10 sm:py-14">
      <header className="mb-8 max-w-2xl">
        <p className="eyebrow">Workspace</p>
        <h1 className="mt-3 text-balance text-[clamp(1.9rem,5vw,2.75rem)] font-semibold leading-tight tracking-tight">Dashboard</h1>
        <p className="mt-2 text-sm text-white/50">
          Saved badges, live endpoints, webhook tokens and usage for this browser workspace.
        </p>
      </header>
      <Dashboard />
    </div>
  );
}
