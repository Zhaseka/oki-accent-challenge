import type { Metadata, Viewport } from "next";
import { Manrope } from "next/font/google";
import "./globals.css";

const manrope = Manrope({ variable: "--font-manrope", subsets: ["latin", "cyrillic"] });

const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "Oki Accent Challenge",
  description: "Прочитай скороговорку, узнай свой акцент за 30 секунд и вызови друга.",
  openGraph: { images: [{ url: "/api/og?d=eyJuIjoiT2tpIiwicyI6ODcsInQiOiJtaXgiLCJ3IjoidGgifQ", width: 1200, height: 630 }] },
};

export const viewport: Viewport = { themeColor: "#fff6ea", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ru" className={manrope.variable}>
      <body>{children}</body>
    </html>
  );
}
