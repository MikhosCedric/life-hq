import type { Cadence, Centavos } from "./types";

const peso = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP", maximumFractionDigits: 0 });
const pesoExact = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP", minimumFractionDigits: 0, maximumFractionDigits: 2 });

export const money = (c: Centavos | number) => peso.format(c / 100);
export const moneyExact = (c: Centavos | number) => pesoExact.format(c / 100);

export const yearlyCost = (amount: Centavos, cadence: Cadence) =>
  amount * (cadence === "weekly" ? 52 : cadence === "monthly" ? 12 : 1);

export const time = (d: Date) => d.toLocaleTimeString("en-PH", { hour: "numeric", minute: "2-digit" });

export const relativeDay = (d: Date) => {
  const today = new Date();
  const diff = Math.round((new Date(today.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 86_400_000);
  if (diff === 0) return time(d);
  if (diff === 1) return "Yesterday";
  if (diff < 7) return d.toLocaleDateString("en-PH", { weekday: "short" });
  return d.toLocaleDateString("en-PH", { month: "short", day: "numeric" });
};
