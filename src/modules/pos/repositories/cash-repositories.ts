import { PaymentMethod } from "@prisma/client";
import { CashSession } from "../entities/cash-session";

export interface ICashSessionRepository {
  /** Turno aberto do terminal (workstationId null = painel). */
  findOpen(establishmentId: string, workstationId: string | null): Promise<CashSession | null>;
  getById(id: string): Promise<CashSession | null>;
  /** Todos os turnos ainda abertos do estabelecimento. */
  listOpen(establishmentId: string): Promise<CashSession[]>;
  listByBusinessDate(establishmentId: string, businessDate: string): Promise<CashSession[]>;
  save(session: CashSession): Promise<CashSession>;
  /** Soma dos pagamentos recebidos no turno, por forma de pagamento. */
  paymentsByMethod(sessionId: string): Promise<Partial<Record<PaymentMethod, number>>>;
  /** Há venda aberta com pagamento deste turno (dinheiro "no limbo")? */
  hasOpenSalesWithPayments(sessionId: string): Promise<boolean>;
}

export interface IDailyClosingRecord {
  id: string;
  businessDate: string;
  snapshot: unknown;
  closedById: string | null;
  closedAt: Date;
}

export interface IDailyClosingRepository {
  upsert(data: { tenantId: string; establishmentId: string; businessDate: string; snapshot: unknown; closedById: string | null }): Promise<IDailyClosingRecord>;
  get(establishmentId: string, businessDate: string): Promise<IDailyClosingRecord | null>;
  list(establishmentId: string, limit?: number): Promise<IDailyClosingRecord[]>;
}
