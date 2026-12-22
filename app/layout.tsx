import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { LangProvider } from "@/components/Lang";
import { translator } from "@/lib/i18n";
import { getLang } from "@/lib/lang-server";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin", "cyrillic", "cyrillic-ext"], style: ["normal", "italic"] });

const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");

export async function generateMetadata(): Promise<Metadata> {
  const t = translator(await getLang());
  return {
  metadataBase: new URL(siteUrl),
  title: "Oki Accent Challenge",
  description: t("Прочитай скороговорку, узнай свой акцент за 30 секунд и вызови друга."),
  openGraph: { images: [{ url: "/api/og?v=9&d=eyJuIjoiT2tpIiwicyI6ODcsInQiOiJtaXgiLCJ3IjoidGgifQ", width: 1200, height: 630 }] },
  };
}

export const viewport: Viewport = { themeColor: "#1f6dcf", width: "device-width", initialScale: 1 };

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const lang = await getLang();
  return (
    <html lang={lang} className={inter.variable}>
      <body>
        <LangProvider initial={lang}>{children}</LangProvider>
      </body>
    </html>
  );
}
