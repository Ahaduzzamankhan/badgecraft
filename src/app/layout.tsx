import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";

// Self-hosted at build time: no third-party font request on any device.
const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
  weight: ["400", "500", "600", "700"],
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#050505" },
  ],
};

export const metadata: Metadata = {
  title: {
    default: "Badgecraft — Premium dynamic SVG badges",
    template: "%s · Badgecraft",
  },
  description:
    "Generate compact, polished SVG badges for any repository, package, API, website or custom data source. Combine up to 20 badges into one row URL: one request, one CDN cache entry. Live editor, dynamic providers and a fast badge API.",
  applicationName: "Badgecraft",
  keywords: ["badges", "svg badges", "readme badges", "github badges", "npm badges", "dynamic badges"],
  openGraph: {
    title: "Badgecraft — Premium dynamic SVG badges",
    description:
      "Compact SVG badges with live data. Eight badges in your README can cost one request, not eight.",
    type: "website",
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={inter.variable} suppressHydrationWarning>
      <body className="min-h-screen font-sans">
        {/* Apply the saved light theme before first paint (no flash). */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{if(localStorage.getItem('badgecraft-theme')==='light')document.documentElement.classList.add('light')}catch(e){}",
          }}
        />
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-white focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-black"
        >
          Skip to content
        </a>
        <SiteHeader />
        <main id="main">{children}</main>
        <SiteFooter />
      </body>
    </html>
  );
}
