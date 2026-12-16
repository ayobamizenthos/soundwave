import type { Metadata, Viewport } from "next";
import "@fontsource/lato/400.css";
import "@fontsource/lato/700.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/700.css";
import "./globals.css";
import { InstallPrompt } from "@/components/InstallPrompt";
import { ServiceWorkerRegistrar } from "@/components/ServiceWorkerRegistrar";

export const metadata: Metadata = {
  title: "SOUNDWAVE",
  description: "Human intelligence platform",
  applicationName: "Sound Wave",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "Sound Wave",
    statusBarStyle: "black-translucent",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  colorScheme: "light",
  themeColor: "#f9fafb",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preload" as="image" href="/assets/phone-hero.webp?v=3" fetchPriority="high" />
        <link rel="preload" as="image" href="/assets/opt/img-1-4076.webp?v=3" fetchPriority="high" />
        <link rel="preload" as="image" href="/assets/alert-1.webp?v=3" fetchPriority="high" />
        <link rel="preload" as="image" href="/assets/alert-2.webp?v=3" fetchPriority="high" />
      </head>
      <body>
        <ServiceWorkerRegistrar />
        <InstallPrompt />
        {children}
      </body>
    </html>
  );
}
