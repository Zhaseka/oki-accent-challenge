import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin", "cyrillic"], style: ["normal", "italic"] });

const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "Oki Accent Challenge",
  description: "Прочитай скороговорку, узнай свой акцент за 30 секунд и вызови друга.",
  openGraph: { images: [{ url: "/api/og?v=4&d=eyJuIjoiT2tpIiwicyI6ODcsInQiOiJtaXgiLCJ3IjoidGgifQ", width: 1200, height: 630 }] },
};

export const viewport: Viewport = { themeColor: "#3f8fe6", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ru" className={inter.variable}>
      <body>{children}</body>
    </html>
  );
}
