import type { Metadata } from "next";
import { PlanFlow } from "@/components/PlanFlow";

export const metadata: Metadata = {
  title: "Твой балл IELTS Speaking и план",
  description: "Ответь на один вопрос Part 1, узнай ориентировочный балл и получи план на каждый день.",
};

export default function PlanPage() {
  return <PlanFlow />;
}
