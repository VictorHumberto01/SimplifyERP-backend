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
