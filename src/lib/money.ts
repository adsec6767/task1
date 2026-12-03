/** Money helpers. Database values are numeric strings; never use floats for storage. */
export function num(value: unknown): number {
  const n = typeof value === "number" ? value : parseFloat(String(value ?? "0"));
  return Number.isFinite(n) ? n : 0;
}

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function money(value: unknown): string {
  return round2(num(value)).toFixed(2);
}

export function formatMoney(value: unknown, currency = "INR"): string {
  const amount = num(value);
  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: currency || "INR",
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

export function formatNumber(value: unknown): string {
  return new Intl.NumberFormat("en-IN").format(num(value));
}
