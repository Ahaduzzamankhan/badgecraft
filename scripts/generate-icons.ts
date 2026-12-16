/**
 * Generates src/lib/badge/icon-data.ts from lucide-static (stroke icons)
 * and simple-icons (brand glyphs). Run with: bun run generate:icons
 *
 * The generated file is committed, so neither package is a runtime dependency.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const root = process.cwd();

const LUCIDE_ICONS = [
  "download",
  "star",
  "git-branch",
  "git-fork",
  "git-merge",
  "git-pull-request",
  "tag",
  "package",
  "box",
  "check",
  "x",
  "triangle-alert",
  "clock",
  "timer",
  "shield-check",
  "shield",
  "zap",
  "activity",
  "server",
  "globe",
  "database",
  "cloud",
  "terminal",
  "code",
  "workflow",
  "lock",
  "key-round",
  "radio",
  "wifi",
  "gauge",
  "users",
  "message-circle",
  "play",
  "heart",
  "eye",
  "coins",
  "layers",
  "cpu",
  "hard-drive",
  "refresh-cw",
  "circle-check",
  "circle-x",
  "circle-dot",
  "ban",
  "rocket",
  "puzzle",
  "flame",
  "trending-up",
  "search",
  "bell",
  "award",
  "scale",
  "book-open",
  "life-buoy",
  "signal",
  "satellite",
  "send",
  "mail",
  "thumbs-up",
  "bar-chart-3",
  "chart-column",
  "link",
  "webhook",
  "dollar-sign",
  "shopping-bag",
  "fingerprint",
  "bug",
  "wrench",
  "sparkles",
];

// Output name -> candidate simple-icons slugs (first match wins).
const BRAND_CANDIDATES: Record<string, string[]> = {
  github: ["github"],
  gitlab: ["gitlab"],
  bitbucket: ["bitbucket"],
  gitea: ["gitea"],
  codeberg: ["codeberg"],
  sourcehut: ["sourcehut"],
  npm: ["npm"],
  pypi: ["pypi"],
  crates: ["crates", "cratesdotorg"],
  maven: ["apachemaven", "maven"],
  nuget: ["nuget"],
  rubygems: ["rubygems"],
  packagist: ["packagist"],
  hex: ["hex", "hexpm"],
  docker: ["docker"],
  rust: ["rust"],
  typescript: ["typescript"],
  javascript: ["javascript"],
  python: ["python"],
  java: ["openjdk"],
  cplusplus: ["cplusplus"],
  go: ["go"],
  kotlin: ["kotlin"],
  swift: ["swift"],
  php: ["php"],
  ruby: ["ruby"],
  react: ["react"],
  nextjs: ["nextdotjs"],
  astro: ["astro"],
  vue: ["vuedotjs"],
  svelte: ["svelte"],
  angular: ["angular"],
  tauri: ["tauri"],
  electron: ["electron"],
  gpui: ["gpui"],
  tailwind: ["tailwindcss"],
  vercel: ["vercel"],
  cloudflare: ["cloudflare"],
  netlify: ["netlify"],
  aws: ["amazonwebservices", "amazonaws"],
  gcp: ["googlecloud"],
  azure: ["microsoftazure", "microsoft"],
  digitalocean: ["digitalocean"],
  firebase: ["firebase"],
  supabase: ["supabase"],
  githubactions: ["githubactions"],
  jenkins: ["jenkins"],
  circleci: ["circleci"],
  travisci: ["travisci"],
  codecov: ["codecov"],
  sonarqube: ["sonarqube"],
  codeql: ["codeql"],
  discord: ["discord"],
  reddit: ["reddit"],
  youtube: ["youtube"],
  twitch: ["twitch"],
  telegram: ["telegram"],
  mastodon: ["mastodon"],
  bluesky: ["bluesky"],
  x: ["x"],
  linkedin: ["linkedin"],
  instagram: ["instagram"],
  huggingface: ["huggingface"],
  linux: ["linux"],
  apple: ["apple"],
  android: ["android"],
  windows: ["windows"],
};

function cleanMarkup(input: string): string {
  return input
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/\s*\n\s*/g, "")
    .replace(/\s{2,}/g, " ")
    .replace(/>\s+</g, "><")
    .trim();
}

async function main() {
  const strokeDir = path.join(root, "node_modules", "lucide-static", "icons");
  const stroke: Record<string, string> = {};
  const missingStroke: string[] = [];

  for (const name of LUCIDE_ICONS) {
    const file = path.join(strokeDir, `${name}.svg`);
    if (!existsSync(file)) {
      missingStroke.push(name);
      continue;
    }
    const raw = readFileSync(file, "utf8");
    const open = raw.indexOf("<svg");
    const openEnd = raw.indexOf(">", open);
    const close = raw.lastIndexOf("</svg>");
    if (open === -1 || openEnd === -1 || close === -1) continue;
    const inner = cleanMarkup(raw.slice(openEnd + 1, close));
    if (inner) stroke[name] = inner;
  }

  const si = (await import("simple-icons")) as Record<string, unknown>;
  const siGet = (si as { get?: (slug: string) => unknown }).get;
  const pool: Array<{ slug?: string; path?: string; hex?: string }> = [];
  for (const value of Object.values(si)) {
    if (value && typeof value === "object" && typeof (value as { path?: unknown }).path === "string") {
      pool.push(value as { slug?: string; path?: string; hex?: string });
    }
  }

  const findBrand = (candidates: string[]) => {
    for (const slug of candidates) {
      if (typeof siGet === "function") {
        const found = siGet(slug) as { path?: string; hex?: string } | undefined;
        if (found?.path) return found;
      }
      const found = pool.find((icon) => icon.slug === slug);
      if (found?.path) return found;
    }
    return null;
  };

  const brand: Record<string, string> = {};
  const brandHex: Record<string, string> = {};
  const missingBrand: string[] = [];

  for (const [name, candidates] of Object.entries(BRAND_CANDIDATES)) {
    const icon = findBrand(candidates);
    if (!icon?.path) {
      missingBrand.push(name);
      continue;
    }
    brand[name] = `<path d="${icon.path}"/>`;
    if (icon.hex) brandHex[name] = `#${icon.hex.toLowerCase()}`;
  }

  const out = `/* AUTO-GENERATED by scripts/generate-icons.ts. Do not edit by hand. */
/* Stroke icons: Lucide (ISC license, lucide.dev). Brand glyphs: Simple Icons (CC0). */

export const STROKE_ICONS: Record<string, string> = ${JSON.stringify(stroke, null, 0)};

export const BRAND_ICONS: Record<string, string> = ${JSON.stringify(brand, null, 0)};

export const BRAND_HEX: Record<string, string> = ${JSON.stringify(brandHex, null, 0)};
`;

  const target = path.join(root, "src", "lib", "badge", "icon-data.ts");
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, out, "utf8");

  console.log(`stroke icons: ${Object.keys(stroke).length}`);
  console.log(`brand icons:  ${Object.keys(brand).length}`);
  if (missingStroke.length) console.warn(`missing lucide: ${missingStroke.join(", ")}`);
  if (missingBrand.length) console.warn(`missing brands: ${missingBrand.join(", ")}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
