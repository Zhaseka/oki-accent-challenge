import type { Metadata } from "next";
import { ChallengeApp } from "@/components/ChallengeApp";
import { decodeChallenge } from "@/lib/challenge";
import { translator } from "@/lib/i18n";

// Ссылка-вызов: в превью Telegram/WhatsApp видна карточка со счётом, друг сразу проходит ту же скороговорку.

export async function generateMetadata({ params }: PageProps<"/c/[d]">): Promise<Metadata> {
  const { d } = await params;
  const c = decodeChallenge(d);
  if (!c) return {};
  // Превью на языке того, кто бросил вызов: так же, как и карточка.
  const t = translator(c.l ?? "ru");
  const title = t("{name}: акцент {score}/100. Побьёшь?", { name: t(c.n), score: c.s });
  const description = t("30 секунд, без регистрации. Прочитай скороговорку и узнай свой балл.");
  return {
    title,
    description,
    openGraph: { title, description, images: [{ url: `/api/og?v=9&d=${d}`, width: 1200, height: 630 }] },
    twitter: { card: "summary_large_image", title, description, images: [`/api/og?v=9&d=${d}`] },
  };
}

export default async function ChallengePage({ params }: PageProps<"/c/[d]">) {
  const { d } = await params;
  return <ChallengeApp challenge={decodeChallenge(d)} />;
}
