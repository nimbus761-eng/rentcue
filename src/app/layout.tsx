import type { Metadata, Viewport } from "next";
import { JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import { ServiceWorkerRegister } from "@/components/pwa/ServiceWorkerRegister";
import { LoadingOverlayProvider } from "@/components/ui/LoadingOverlayProvider";
import { RouteProgressBar } from "@/components/ui/RouteProgressBar";
import "./globals.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://rentcue.dpdns.org";
const DEFAULT_TITLE = "RentCue — Tenant Billing Portal";
const DEFAULT_DESCRIPTION =
  "View your monthly rent, utility breakdown, and payment status in one simple portal.";

export const viewport: Viewport = {
  themeColor: "#1E2B3A",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: DEFAULT_TITLE,
    template: "%s | RentCue",
  },
  description: DEFAULT_DESCRIPTION,
  appleWebApp: {
    capable: true,
    title: "RentCue",
    statusBarStyle: "default",
  },
  icons: {
    icon: "/logo.png",
    apple: "/icons/apple-touch-icon.png",
  },
  openGraph: {
    type: "website",
    siteName: "RentCue",
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
    url: "https://rentcue.dpdns.org",
  },
  twitter: {
    card: "summary_large_image",
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={`${plusJakartaSans.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col overflow-x-hidden bg-canvas font-sans text-ink selection:bg-accent/15 selection:text-ink">
        <ServiceWorkerRegister />
        <RouteProgressBar />
        <LoadingOverlayProvider>{children}</LoadingOverlayProvider>
      </body>
    </html>
  );
}
