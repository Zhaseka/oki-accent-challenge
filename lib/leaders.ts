// Люди, баллы и сроки придуманы. Настоящему лидерборду нужны база и аккаунты.
export type Leader = { name: string; score: number; months: number };
export const LEADERS: Leader[] = [
  { name: "Аружан", score: 84, months: 5 },
  { name: "Тимур", score: 82, months: 3.5 },
  { name: "Дана", score: 79, months: 3 },
  { name: "Санжар", score: 74, months: 2.5 },
  { name: "Камила", score: 69, months: 2 },
  { name: "Ерлан", score: 61, months: 1.5 },
  { name: "Мадина", score: 52, months: 1 },
];
