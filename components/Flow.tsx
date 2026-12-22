import type { ComponentProps, ReactNode } from "react";
import { Oki } from "./Oki";

// Общие кирпичики экранов на небе: кот с репликой, карточка, мелкий текст.
export function Say({ big, children, ...oki }: { big?: boolean; children: string } & Omit<ComponentProps<typeof Oki>, "text">) {
  return (
    <div className={big ? "say big" : "say"}>
      <Oki text={children} {...oki} />
    </div>
  );
}

export const Card = ({ children }: { children: ReactNode }) => <section className="card flow-card">{children}</section>;
export const Fine = ({ children }: { children: ReactNode }) => <p className="fine">{children}</p>;
