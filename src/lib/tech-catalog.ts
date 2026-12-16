/** Client-safe catalog of technology badge templates (static "made with" style badges). */
export type TechCategory = "languages" | "frameworks" | "hosting" | "ci" | "community" | "packages";

export interface TechCategoryMeta {
  id: TechCategory;
  name: string;
  description: string;
}

export const TECH_CATEGORIES: TechCategoryMeta[] = [
  { id: "languages", name: "Programming Languages", description: "Show the language behind a project." },
  { id: "frameworks", name: "Frameworks and Libraries", description: "Static badges with brand colors and inline icons." },
  { id: "packages", name: "Package Managers", description: "Static badges for registries, plus live version and download providers." },
  { id: "hosting", name: "Hosting and Infrastructure", description: "Deployment targets and cloud platforms." },
  { id: "ci", name: "CI, CD and Quality", description: "Pipelines, coverage and code scanning tools." },
  { id: "community", name: "Community and Social", description: "Where your community meets." },
];

export interface TechTemplate {
  name: string;
  icon: string;
  category: TechCategory;
  /** Optional brand color override. null = use the brand icon color or the default. */
  color?: string | null;
  label?: string;
}

export const TECH_TEMPLATES: TechTemplate[] = [
  // Languages
  { name: "Rust", icon: "rust", category: "languages" },
  { name: "TypeScript", icon: "typescript", category: "languages" },
  { name: "JavaScript", icon: "javascript", category: "languages" },
  { name: "Python", icon: "python", category: "languages" },
  { name: "Java", icon: "java", category: "languages" },
  { name: "C++", icon: "cplusplus", category: "languages" },
  { name: "Go", icon: "go", category: "languages" },
  { name: "Kotlin", icon: "kotlin", category: "languages" },
  { name: "Swift", icon: "swift", category: "languages" },
  { name: "PHP", icon: "php", category: "languages" },
  { name: "Ruby", icon: "ruby", category: "languages" },

  // Frameworks
  { name: "React", icon: "react", category: "frameworks" },
  { name: "Next.js", icon: "nextjs", category: "frameworks" },
  { name: "Astro", icon: "astro", category: "frameworks" },
  { name: "Vue", icon: "vue", category: "frameworks" },
  { name: "Svelte", icon: "svelte", category: "frameworks" },
  { name: "Angular", icon: "angular", category: "frameworks" },
  { name: "Tauri", icon: "tauri", category: "frameworks" },
  { name: "Electron", icon: "electron", category: "frameworks" },
  { name: "GPUI", icon: "layers", category: "frameworks", color: "#38BDF8" },
  { name: "Tailwind CSS", icon: "tailwind", category: "frameworks" },

  // Packages and forges
  { name: "GitHub", icon: "github", category: "packages" },
  { name: "GitLab", icon: "gitlab", category: "packages" },
  { name: "Bitbucket", icon: "bitbucket", category: "packages" },
  { name: "Codeberg", icon: "codeberg", category: "packages" },
  { name: "Gitea", icon: "gitea", category: "packages" },
  { name: "SourceHut", icon: "sourcehut", category: "packages" },
  { name: "npm", icon: "npm", category: "packages" },
  { name: "PyPI", icon: "pypi", category: "packages" },
  { name: "crates.io", icon: "package", category: "packages", color: "#F97316" },
  { name: "Maven Central", icon: "maven", category: "packages" },
  { name: "NuGet", icon: "nuget", category: "packages" },
  { name: "RubyGems", icon: "rubygems", category: "packages" },
  { name: "Packagist", icon: "packagist", category: "packages" },
  { name: "Hex.pm", icon: "package", category: "packages", color: "#7C3AED" },
  { name: "Docker Hub", icon: "docker", category: "packages" },

  // Hosting
  { name: "Vercel", icon: "vercel", category: "hosting" },
  { name: "Cloudflare", icon: "cloudflare", category: "hosting" },
  { name: "Netlify", icon: "netlify", category: "hosting" },
  { name: "AWS", icon: "aws", category: "hosting" },
  { name: "Google Cloud", icon: "gcp", category: "hosting" },
  { name: "Azure", icon: "cloud", category: "hosting", color: "#0078D4" },
  { name: "DigitalOcean", icon: "digitalocean", category: "hosting" },
  { name: "Firebase", icon: "firebase", category: "hosting" },
  { name: "Supabase", icon: "supabase", category: "hosting" },

  // CI and quality
  { name: "GitHub Actions", icon: "githubactions", category: "ci" },
  { name: "GitLab CI", icon: "gitlab", category: "ci" },
  { name: "Jenkins", icon: "jenkins", category: "ci" },
  { name: "CircleCI", icon: "circleci", category: "ci" },
  { name: "Travis CI", icon: "travisci", category: "ci" },
  { name: "Codecov", icon: "codecov", category: "ci" },
  { name: "SonarQube", icon: "sonarqube", category: "ci" },
  { name: "CodeQL", icon: "shield-check", category: "ci", color: "#4F46E5" },

  // Community
  { name: "Discord", icon: "discord", category: "community" },
  { name: "Reddit", icon: "reddit", category: "community" },
  { name: "YouTube", icon: "youtube", category: "community" },
  { name: "Twitch", icon: "twitch", category: "community" },
  { name: "Telegram", icon: "telegram", category: "community" },
  { name: "Mastodon", icon: "mastodon", category: "community" },
];

/** Pick readable text color for a hex background. */
export function contrastText(hex: string | null | undefined): string {
  if (!hex) return "#FFFFFF";
  const normalized = hex.replace("#", "");
  const full = normalized.length === 3 ? normalized.split("").map((c) => c + c).join("") : normalized.slice(0, 6);
  if (full.length !== 6) return "#FFFFFF";
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  const toLinear = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const luminance = 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
  return luminance > 0.5 ? "#0B1020" : "#FFFFFF";
}
