import type { Metadata } from "next";
import { Dashboard } from "@/components/dashboard/dashboard";

export const metadata: Metadata = {
  title: "Dashboard",
  description: "Manage saved badges, live URLs, webhooks and API usage.",
};

export default function DashboardPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <header className="mb-8 max-w-2xl">
        <p className="text-sm font-medium text-white/45">Workspace</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Dashboard</h1>
        <p className="mt-2 text-sm text-white/50">
          Saved badges, live endpoints, webhook tokens and usage for this browser workspace.
        </p>
      </header>
      <Dashboard />
    </div>
  );
}
