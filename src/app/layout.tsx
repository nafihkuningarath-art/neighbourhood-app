import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { APP_NAME, APP_SHORT_NAME } from "@/lib/config";
import { RegisterSW } from "@/components/RegisterSW";
import { GlassBackdrop } from "@/components/GlassBackdrop";
import { SplashIntro } from "@/components/SplashIntro";
import "./globals.css";

// Plus Jakarta Sans (SIL Open Font License), stored in the app so it works offline too
const jakarta = localFont({
  src: "./fonts/PlusJakartaSans.woff2",
  variable: "--font-jakarta",
  weight: "200 800",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: APP_NAME, template: `%s · ${APP_NAME}` },
  description: "Private household and member register for our community.",
  applicationName: APP_SHORT_NAME,
  appleWebApp: { capable: true, title: APP_SHORT_NAME, statusBarStyle: "default" },
  robots: { index: false, follow: false, nocache: true },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#EEF2DC",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`h-full ${jakarta.variable}`}>
      <body className="min-h-full font-sans">
        <GlassBackdrop />
        <SplashIntro />
        {children}
        <RegisterSW />
      </body>
    </html>
  );
}
