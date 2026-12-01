// Os estabelecimentos atendidos hoje estão no Brasil; a "data de operação"
// define quando a numeração diária dos pedidos reinicia (#1 a cada dia).
const BUSINESS_TIME_ZONE = "America/Sao_Paulo";

const formatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: BUSINESS_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Data de operação no formato YYYY-MM-DD. */
export function toBusinessDate(date: Date = new Date()): string {
  return formatter.format(date);
}

/** Valida uma data YYYY-MM-DD de verdade (rejeita 2026-13-99, 2026-02-30...). */
export function isValidBusinessDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T12:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
