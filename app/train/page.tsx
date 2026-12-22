import type { Metadata } from "next";
import { Train } from "@/components/Train";
import { translator } from "@/lib/i18n";
import { getLang } from "@/lib/lang-server";

export async function generateMetadata(): Promise<Metadata> {
  const t = translator(await getLang());
  return { title: t("Тренировка звуков"), description: t("Послушай звук, повтори на камеру и узнай, что получилось.") };
}

export default function TrainPage() {
  return <Train />;
}
