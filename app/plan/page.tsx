import type { Metadata } from "next";
import { PlanFlow } from "@/components/PlanFlow";
import { translator } from "@/lib/i18n";
import { getLang } from "@/lib/lang-server";

export async function generateMetadata(): Promise<Metadata> {
  const t = translator(await getLang());
  return {
    title: t("Твой уровень произношения и план"),
    description: t("Прочитай три фразы, узнай уровень от A1 до C1 и получи план на каждый день."),
  };
}

export default function PlanPage() {
  return <PlanFlow />;
}
