import type { Metadata } from "next";
import { Bonus } from "@/components/Bonus";
import { translator } from "@/lib/i18n";
import { getLang } from "@/lib/lang-server";

export async function generateMetadata(): Promise<Metadata> {
  const t = translator(await getLang());
  return { title: t("Пошаговый план и колесо бонусов"), robots: { index: false } };
}

export default function BonusPage() {
  return <Bonus />;
}
