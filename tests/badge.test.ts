import { describe, expect, it } from "vitest";
import {
  THEME_LIST,
  badgeId,
  clampNumber,
  computeLayout,
  escapeXml,
  gradientVector,
  hasIcon,
  hashString,
  isSafeSvg,
  measureText,
  parseColor,
  renderBadge,
  renderErrorBadge,
  resolveConfig,
  sanitizeText,
  themeStyleConfig,
} from "@/lib/badge";
import { isPrivateAddress } from "@/lib/server/guard";
import { formatCount, formatDuration } from "@/lib/providers/http";
import { extractPointer, formatJsonScalar } from "@/lib/providers/custom";
import {
  buildCustomBadgeUrl,
  buildProviderBadgeUrl,
  configToQuery,
  htmlSnippet,
  markdownSnippet,
} from "@/lib/client/badge-url";

const GLASS_EXAMPLE = {
  ...themeStyleConfig("glass"),
  theme: "glass" as const,
  label: "downloads",
  value: "60",
  icon: "circle-check",
  animation: "shine" as const,
};

describe("renderer: reference design", () => {
  const svg = renderBadge({ label: "downloads", value: "361", icon: "download" });

  it("renders a compact 28px badge with the reference structure", () => {
    expect(svg.startsWith("<svg xmlns=\"http://www.w3.org/2000/svg\"")).toBe(true);
    expect(svg).toContain('height="28"');
    expect(svg).toContain('viewBox="0 0 ');
    expect(svg).toContain('role="img"');
    expect(svg).toContain('aria-label="DOWNLOADS: 361"');
    expect(svg).toContain("<title>DOWNLOADS: 361</title>");
  });

  it("uses the reference colors, sheen, radius and border", () => {
    expect(svg).toContain('fill="#149B6B"'); // value section
    expect(svg).toContain('fill="#151922"'); // label section
    expect(svg).toContain('rx="6"');
    expect(svg).toContain('stop-color="#FFFFFF" stop-opacity="0.07"');
    expect(svg).toContain('stop-color="#000000" stop-opacity="0.1"');
    expect(svg).toContain('fill="none" stroke="#FFFFFF" stroke-opacity="0.14"');
    expect(svg).toContain('fill="#A7B0BE"');
  });

  it("uses Inter for the uppercase label and Space Mono for the value", () => {
    expect(svg).toContain("font-family=\"Inter, 'Segoe UI', system-ui");
    expect(svg).toContain("font-family=\"'Space Mono', ui-monospace");
    expect(svg).toContain('font-size="10.5"');
    expect(svg).toContain('font-size="11.5"');
    expect(svg).toContain('font-weight="600"');
    expect(svg).toContain('font-weight="700"');
    expect(svg).toContain('letter-spacing="1.1"');
    expect(svg).toContain('dominant-baseline="central"');
    expect(svg).toContain('text-anchor="middle"');
    expect(svg).toContain(">DOWNLOADS</text>");
    expect(svg).toContain(">361</text>");
  });

  it("places the icon inside the label with the reference paddings", () => {
    // padding 10 + icon 14 + gap 6 = label text starts at x=30
    expect(svg).toContain('<text x="30" y="14"');
    // the icon is a stroke icon drawn in a 24 grid at 14px
    expect(svg).toContain("stroke-width=");
    expect(svg).toContain('stroke="#D7DEE8"');
  });

  it("is compact and safe", () => {
    expect(svg.length).toBeLessThan(2500);
    expect(isSafeSvg(svg)).toBe(true);
    expect(svg).not.toContain("<script");
    expect(svg).not.toContain(" onload");
  });
});

describe("layout: dynamic widths", () => {
  const layoutFor = (config: Parameters<typeof renderBadge>[0]) =>
    computeLayout({ label: resolveConfig(config).label, value: resolveConfig(config).value, style: resolveConfig(config) });

  it("derives widths from measured text instead of fixed values", () => {
    const short = layoutFor({ label: "a", value: "1" });
    const long = layoutFor({ label: "a much longer label", value: "1" });
    const wideValue = layoutFor({ label: "a", value: "1,234,567.89" });
    expect(long.width).toBeGreaterThan(short.width);
    expect(wideValue.width).toBeGreaterThan(short.width);
    expect(short.width).toBe(short.labelWidth + short.valueWidth);
  });

  it("never clips text inside its section", () => {
    const config = { label: "downloads", value: "60", icon: "circle-check" };
    const resolved = resolveConfig(config);
    const layout = computeLayout({ label: resolved.label, value: resolved.value, style: resolved });
    const label = layout.label!;
    const value = layout.value!;
    const labelTextWidth = measureText(label.text, {
      font: resolved.labelFont,
      fontSize: resolved.labelFontSize,
      fontWeight: resolved.labelWeight,
      letterSpacing: resolved.labelLetterSpacing,
    });
    const valueTextWidth = measureText(value.text, {
      font: resolved.valueFont,
      fontSize: resolved.valueFontSize,
      fontWeight: resolved.valueWeight,
      letterSpacing: resolved.valueLetterSpacing,
    });
    // label: text starts after padding + icon + gap, and ends before padding
    expect(label.textX).toBe(resolved.padding + resolved.iconSize + resolved.gap);
    expect(label.textX + labelTextWidth).toBeLessThanOrEqual(label.width - resolved.padding + 0.01);
    // value: centered with room on both sides
    expect(value.textX).toBeCloseTo(label.width + value.width / 2, 1);
    expect(valueTextWidth).toBeLessThanOrEqual(value.width - resolved.padding * 2 + 0.01);
    // value section respects the minimum width
    expect(value.width).toBeGreaterThanOrEqual(resolved.minValueWidth);
    expect(layout.width).toBe(label.width + value.width);
  });

  it("handles missing label, missing value and empty input", () => {
    const valueOnly = renderBadge({ label: "", value: "only-value", icon: "star" });
    expect(valueOnly).toContain(">only-value</text>");
    expect(valueOnly).not.toContain("<text x=\"10\" y=\"14\" dominant-baseline=\"central\" font-family=\"Inter");

    const labelOnly = renderBadge({ label: "only-label", value: "" });
    expect(labelOnly).toContain(">ONLY-LABEL</text>");
    expect(labelOnly).not.toContain("Space Mono");

    const empty = renderBadge({ label: "", value: "" });
    expect(empty).toContain(">badge</text>");
  });

  it("supports right-positioned icons and custom padding", () => {
    const resolved = resolveConfig({ label: "status", value: "ok", icon: "check", iconPosition: "right", padding: 12 });
    const layout = computeLayout({ label: resolved.label, value: resolved.value, style: resolved });
    expect(layout.value!.icon).not.toBeNull();
    expect(layout.label!.icon).toBeNull();
    const iconX = layout.value!.icon!.x;
    expect(iconX).toBe(layout.width - 12 - resolved.iconSize);
    expect(layout.value!.textX).toBeLessThan(iconX);
  });

  it("scales typography with badge height", () => {
    const svg = renderBadge({ label: "tall", value: "40", height: 40 });
    expect(svg).toContain('height="40"');
    // 10.5 * 40/28 = 15; 11.5 * 40/28 = 16.43
    expect(svg).toContain('font-size="15"');
    expect(svg).toContain('font-size="16.43"');
  });
});

describe("themes and customization", () => {
  it("renders every built-in theme as valid, safe SVG", () => {
    expect(THEME_LIST.map((theme) => theme.id)).toEqual([
      "premium-dark",
      "minimal",
      "flat",
      "glass",
      "gradient",
      "classic",
    ]);
    for (const theme of THEME_LIST) {
      const svg = renderBadge({ theme: theme.id, label: theme.sample.label, value: theme.sample.value, icon: theme.sample.icon });
      expect(isSafeSvg(svg)).toBe(true);
      expect(svg).toContain("<svg");
    }
  });

  it("applies gradients with angle and target", () => {
    const svg = renderBadge({
      label: "stars",
      value: "12.8k",
      gradientFrom: "#8B5CF6",
      gradientTo: "#EC4899",
      gradientTarget: "both",
      gradientAngle: 0,
    });
    expect(svg).toContain('stop-color="#8b5cf6"');
    expect(svg).toContain('stop-color="#ec4899"');
    const gradients = svg.match(/<linearGradient id="(vg|lg)-/g) ?? [];
    expect(gradients.length).toBe(2);
    expect(gradientVector(0)).toEqual({ x1: 0, y1: 0.5, x2: 1, y2: 0.5 });
    expect(gradientVector(90)).toEqual({ x1: 0.5, y1: 0, x2: 0.5, y2: 1 });
  });

  it("disables a theme gradient with empty stops", () => {
    const svg = renderBadge({ theme: "glass", label: "a", value: "b", gradientFrom: "", gradientTo: "" });
    expect(svg).not.toContain("<linearGradient id=\"vg-");
  });

  it("can remove sheen, border and radius", () => {
    const svg = renderBadge({ label: "x", value: "y", sheen: 0, borderOpacity: 0, borderRadius: 0 });
    expect(svg).not.toContain("<clipPath");
    expect(svg).not.toContain("stroke-opacity");
    expect(svg).not.toContain("stop-opacity=\"0.07\"");
  });

  it("supports custom fonts, colors and icon colors", () => {
    const svg = renderBadge({
      label: "custom",
      value: "OK",
      labelFont: "serif",
      valueFont: "mono",
      labelWeight: 800,
      valueWeight: 400,
      valueColor: "#0F172A",
      valueTextColor: "#FDE68A",
      icon: "star",
      iconColor: "#FACC15",
      uppercase: false,
    });
    expect(svg).toContain("font-family=\"Georgia, 'Times New Roman', serif\"");
    expect(svg).toContain("font-weight=\"800\"");
    expect(svg).toContain("font-weight=\"400\"");
    expect(svg).toContain('fill="#0f172a"');
    expect(svg).toContain('fill="#fde68a"');
    expect(svg).toContain('stroke="#facc15"');
    expect(svg).toContain(">custom</text>");
  });
});

describe("animations", () => {
  it("adds nothing when animation is none", () => {
    const svg = renderBadge({ label: "static", value: "1", animation: "none" });
    expect(svg).not.toContain("<style>");
    expect(svg).not.toContain("<animate");
    expect(svg).not.toContain("animation:");
  });

  it("pulse and count use scoped CSS with reduced-motion support", () => {
    const pulse = renderBadge({ label: "status", value: "up", animation: "pulse" });
    expect(pulse).toContain("@keyframes");
    expect(pulse).toContain("prefers-reduced-motion:reduce");
    expect(pulse).toContain("infinite");
    expect(isSafeSvg(pulse)).toBe(true);

    const count = renderBadge({ label: "stars", value: "12.8k", animation: "count" });
    expect(count).toContain("translateY(6px)");
    expect(count).toMatch(/<g class="b[a-z0-9]+-v"><text/);
    expect(isSafeSvg(count)).toBe(true);
  });

  it("shine and loading use SMIL sweeps that start hidden", () => {
    for (const animation of ["shine", "loading"] as const) {
      const svg = renderBadge({ label: "build", value: "passing", animation });
      expect(svg).toContain("<animateTransform");
      expect(svg).toContain('repeatCount="indefinite"');
      expect(svg).toContain('<g opacity="0">');
      expect(svg).not.toContain("<script");
      expect(isSafeSvg(svg)).toBe(true);
    }
  });

  it("gradient animation animates stop colors when a gradient exists and falls back to a sweep otherwise", () => {
    const withGradient = renderBadge({ theme: "gradient", label: "stars", value: "9", animation: "gradient", animationSpeed: 5 });
    expect(withGradient).toContain('<animate attributeName="stop-color"');
    expect(withGradient).toContain('dur="5s"');
    expect(isSafeSvg(withGradient)).toBe(true);

    const withoutGradient = renderBadge({ label: "plain", value: "9", animation: "gradient" });
    expect(withoutGradient).toContain("<animateTransform");
  });

  it("icon animation targets the inner icon group", () => {
    const svg = renderBadge({ label: "ping", value: "ok", icon: "circle-dot", animation: "icon" });
    expect(svg).toContain("transform-box:fill-box");
    expect(svg).toMatch(/<g class="b[a-z0-9]+-i">/);
  });

  it("keeps animation speed configurable and clamped", () => {
    const svg = renderBadge({ label: "a", value: "b", animation: "pulse", animationSpeed: 3.5 });
    expect(svg).toContain("3.5s");
    expect(resolveConfig({ label: "a", value: "b", animation: "pulse", animationSpeed: 999 }).animationSpeed).toBe(30);
  });
});

describe("sanitizer and safety", () => {
  it("escapes XML special characters", () => {
    expect(escapeXml(`<a href="x">&'</a>`)).toBe("&lt;a href=&quot;x&quot;&gt;&amp;'&lt;/a&gt;");
  });

  it("removes control and bidi characters and limits length", () => {
    expect(sanitizeText("  hello\u0000\u202Eworld  ")).toBe("helloworld");
    expect(sanitizeText("  a \n\t b  ")).toBe("a b");
    expect(sanitizeText("x".repeat(100), 10)).toHaveLength(10);
    expect(sanitizeText(null)).toBe("");
  });

  it("validates hex colors and clamps numbers", () => {
    expect(parseColor("#abc", "#000000")).toBe("#aabbcc");
    expect(parseColor("#149B6B", "#000000")).toBe("#149b6b");
    expect(parseColor("red", "#149B6B")).toBe("#149B6B");
    expect(parseColor("url(#x)", "#149B6B")).toBe("#149B6B");
    expect(clampNumber(999, 0, 10, 5)).toBe(10);
    expect(clampNumber("abc", 0, 10, 5)).toBe(5);
  });

  it("escapes injected markup and rejects unsafe SVG patterns", () => {
    const svg = renderBadge({
      label: '<script>alert("x")</script>',
      value: "\" onload=\"alert(1)",
    });
    expect(svg).not.toContain("<script");
    expect(svg).not.toContain('onload="alert');
    expect(svg).toContain("&lt;SCRIPT&gt;");
    expect(isSafeSvg(svg)).toBe(true);
    expect(isSafeSvg('<svg onload="alert(1)"></svg>')).toBe(false);
    expect(isSafeSvg("<svg><script>alert(1)</script></svg>")).toBe(false);
    expect(isSafeSvg("<svg><a href=\"https://evil.test\"><text>x</text></a></svg>")).toBe(false);
  });

  it("only renders icons from the built-in library", () => {
    expect(hasIcon("download")).toBe(true);
    expect(hasIcon("circle-check")).toBe(true);
    expect(hasIcon("github")).toBe(true);
    expect(hasIcon("<script>")).toBe(false);
    expect(hasIcon("none")).toBe(false);
    const svg = renderBadge({ label: "x", value: "y", icon: "<svg onload=alert(1)>" });
    expect(svg).not.toContain("onload");
    expect(svg).not.toContain("alert");
  });

  it("rejects private addresses for SSRF protection", () => {
    for (const ip of ["127.0.0.1", "10.0.0.5", "172.16.4.2", "192.168.1.1", "169.254.169.254", "100.64.0.1", "::1", "fd00::1", "fe80::1", "::ffff:127.0.0.1"]) {
      expect(isPrivateAddress(ip)).toBe(true);
    }
    for (const ip of ["8.8.8.8", "1.1.1.1", "104.16.0.1", "2606:4700:4700::1111"]) {
      expect(isPrivateAddress(ip)).toBe(false);
    }
  });

  it("renders a safe error badge", () => {
    const svg = renderErrorBadge("invalid", "height must be <= 56");
    expect(svg).toContain(">INVALID</text>");
    expect(svg).toContain(">height must be &lt;= 56</text>");
    expect(isSafeSvg(svg)).toBe(true);
  });
});

describe("deterministic IDs", () => {
  it("produces identical output and IDs for identical configs", () => {
    const config = { label: "downloads", value: "361", icon: "download", animation: "shine" as const };
    const a = renderBadge(config);
    const b = renderBadge({ ...config });
    expect(a).toBe(b);
    const idA = a.match(/clip-(b[a-z0-9]+)/)?.[1];
    const idB = b.match(/clip-(b[a-z0-9]+)/)?.[1];
    expect(idA).toBeDefined();
    expect(idA).toBe(idB);
    expect(badgeId(resolveConfig(config))).toBe(idA);
    expect(hashString("badgecraft")).toBe(hashString("badgecraft"));
  });

  it("produces different IDs for different configs", () => {
    const a = renderBadge({ label: "downloads", value: "361" });
    const b = renderBadge({ label: "downloads", value: "362" });
    const idA = a.match(/clip-(b[a-z0-9]+)/)?.[1];
    const idB = b.match(/clip-(b[a-z0-9]+)/)?.[1];
    expect(idA).not.toBe(idB);
  });
});

describe("URL builders and snippets", () => {
  it("omits theme defaults so custom URLs stay short", () => {
    const query = configToQuery(GLASS_EXAMPLE).toString();
    expect(query).toBe("theme=glass&label=downloads&value=60&icon=circle-check&animation=shine");
    const { path } = buildCustomBadgeUrl("https://badges.test", GLASS_EXAMPLE);
    expect(path).toBe("/api/v1/badge/custom.svg?theme=glass&label=downloads&value=60&icon=circle-check&animation=shine");
  });

  it("includes only values that differ from the theme", () => {
    const query = configToQuery({ theme: "glass", label: "a", value: "b", valueColor: "#FF0000", sheen: 0.2 }).toString();
    expect(query).toContain("valueColor=%23FF0000");
    expect(query).toContain("sheen=0.2");
    expect(query).not.toContain("labelColor");
    expect(query).not.toContain("gradientFrom");
  });

  it("serializes disabled gradients and hidden icons", () => {
    const disabled = configToQuery({ theme: "glass", label: "a", value: "b", gradientFrom: "", gradientTo: "" }).toString();
    expect(disabled).toContain("gradientFrom=");
    expect(disabled).toContain("gradientTo=");
    const noIcon = configToQuery({ label: "a", value: "b", icon: null, animation: "none" }).toString();
    expect(noIcon).toBe("label=a&value=b&icon=none");
  });

  it("builds provider URLs in path style when all parameters exist", () => {
    const pathStyle = buildProviderBadgeUrl("https://badges.test", {
      provider: "github",
      metric: "stars",
      params: { owner: "vercel", repo: "next.js" },
      metricMeta: {
        id: "stars",
        name: "Stars",
        description: "",
        params: [
          { name: "owner", description: "", example: "" },
          { name: "repo", description: "", example: "" },
        ],
        defaultLabel: "stars",
        icon: "star",
        cacheSeconds: 1800,
        example: [],
      },
    });
    expect(pathStyle.path).toBe("/api/v1/badge/github/stars/vercel/next.js.svg");

    const scoped = buildProviderBadgeUrl("https://badges.test", {
      provider: "npm",
      metric: "version",
      params: { package: "@types/node" },
      metricMeta: {
        id: "version",
        name: "Version",
        description: "",
        params: [{ name: "package", description: "", example: "react" }],
        defaultLabel: "npm",
        icon: "npm",
        cacheSeconds: 600,
        example: ["react"],
      },
    });
    expect(scoped.path).toBe("/api/v1/badge/npm/version/%40types%2Fnode.svg");

    const queryStyle = buildProviderBadgeUrl("https://badges.test", {
      provider: "json",
      metric: "json",
      params: { url: "https://api.example.com/stats.json", pointer: "/count" },
    });
    expect(queryStyle.url).toContain("https://badges.test/api/v1/badge/json/json.svg?url=");
    expect(queryStyle.url).toContain("pointer=%2Fcount");
  });

  it("builds markdown and HTML snippets", () => {
    expect(markdownSnippet("npm: 1.0", "https://x.test/b.svg")).toBe("![npm: 1.0](https://x.test/b.svg)");
    expect(htmlSnippet('a"b', "https://x.test/b.svg")).toBe('<img src="https://x.test/b.svg" alt="a&quot;b" height="28" />');
  });
});

describe("provider helpers", () => {
  it("formats counts and durations", () => {
    expect(formatCount(999)).toBe("999");
    expect(formatCount(1284)).toBe("1.28k");
    expect(formatCount(12840)).toBe("12.8k");
    expect(formatCount(1_284_000)).toBe("1.28m");
    expect(formatDuration(142)).toBe("142ms");
    expect(formatDuration(1500)).toBe("1.5s");
  });

  it("extracts JSON pointer and dot path values", () => {
    const data = { data: { stars: 42, list: [{ name: "x" }] }, "a/b": 1 };
    expect(extractPointer(data, "/data/stars")).toBe(42);
    expect(extractPointer(data, "data.list.0.name")).toBe("x");
    expect(extractPointer(data, "/a~1b")).toBe(1);
    expect(extractPointer(data, "/missing")).toBeUndefined();
    expect(extractPointer(data, "/data/list/9")).toBeUndefined();
  });

  it("formats JSON scalars and rejects objects", () => {
    expect(formatJsonScalar(12840, "auto")).toBe("12.8k");
    expect(formatJsonScalar(12.4, "raw")).toBe("12.4");
    expect(formatJsonScalar(1284, "integer")).toBe("1,284");
    expect(formatJsonScalar("  passing ", "auto")).toBe("passing");
    expect(formatJsonScalar(true, "auto")).toBe("true");
    expect(formatJsonScalar({ a: 1 }, "auto")).toBeNull();
  });
});
