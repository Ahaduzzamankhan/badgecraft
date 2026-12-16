import { Suspense } from "react";
import type { Metadata } from "next";
import { Editor } from "@/components/editor/editor";
import { THEME_LIST } from "@/lib/badge/themes";
import { listIcons } from "@/lib/badge/icons";
import { listProviderMeta } from "@/lib/providers/registry";

export const metadata: Metadata = {
  title: "Badge editor",
  description: "Design custom SVG badges or connect live data with instant preview.",
};

export const dynamic = "force-dynamic";

export default function EditorPage() {
  const providers = listProviderMeta();
  const icons = listIcons();
  const themes = THEME_LIST;

  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl px-4 py-16 text-sm text-muted-foreground sm:px-6">
          Loading editor...
        </div>
      }
    >
      <Editor providers={providers} icons={icons} themes={themes} />
    </Suspense>
  );
}
