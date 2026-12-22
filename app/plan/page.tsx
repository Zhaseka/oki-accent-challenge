import type { Metadata } from "next";
import { PlanFlow } from "@/components/PlanFlow";

export const metadata: Metadata = {
  title: "Твой уровень произношения и план",
  description: "Прочитай три фразы, узнай уровень от A1 до C1 и получи план на каждый день.",
};

export default function PlanPage() {
  return <PlanFlow />;
}
