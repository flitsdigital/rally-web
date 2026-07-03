import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

// SF Pro op Mac (via -apple-system in de stack); Inter self-hosted als
// cross-platform fallback zodat Windows óók een SF-achtig gezicht krijgt.
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

export const metadata: Metadata = {
  title: "Rally",
  description: "Premium rally-planner. Zelfde routes en crews als de app.",
};

// De kaart heeft eigen zoom; page-pinch-zoom verschuift de visual viewport en
// verpest Mapbox' touch-mapping. Daarom vergrendeld.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="nl" className={inter.variable}>
      <body>{children}</body>
    </html>
  );
}
