import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { SiteFooter } from "@/components/shell/SiteFooter";
import { SiteHeader } from "@/components/shell/SiteHeader";
import { ProjectCursor } from "@/components/projects/ProjectCursor";
import { SmoothScroll } from "@/components/shell/SmoothScroll";
import { PageGrain } from "@/components/shell/PageGrain";
import { site } from "@/lib/site";
import { TransitionProvider } from "@/components/transitions/TransitionProvider";
import { RouteReady } from "@/components/transitions/RouteReady";
import "./globals.scss";

// next/font downloads at build time and self-hosts — no runtime Google requests.
const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: {
    default: `${site.name} — Independent design & technology studio`,
    template: `%s — ${site.name}`,
  },
  description: site.descriptor,
  // Keep the whole site out of search indexes until mock content is replaced.
  robots: site.preLaunch ? { index: false, follow: false } : undefined,
  openGraph: {
    siteName: site.name,
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#f5f5f3",
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable}`}>
      <body>
        <TransitionProvider>
        <a href="#main" className="skip-link ui">
          Skip to content
        </a>
        <SiteHeader />
        <main id="main" tabIndex={-1}>
          {children}
          <RouteReady />
        </main>
        <SiteFooter />
        <ProjectCursor />
        <SmoothScroll />
        </TransitionProvider>
        {/* Outside the transition wrapper so no ancestor can contain/clip it. */}
        <PageGrain />
      </body>
    </html>
  );
}
