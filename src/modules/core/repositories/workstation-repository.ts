import { Workstation } from "../entities/workstation";

export interface IWorkstationRepository {
  listByTenantId(tenantId: string): Promise<Workstation[]>;
  getById(id: string): Promise<Workstation | null>;
  getByName(tenantId: string, name: string): Promise<Workstation | null>;
  getByPairingCodeHash(codeHash: string): Promise<Workstation | null>;
  getByDeviceTokenHash(tokenHash: string): Promise<Workstation | null>;
  /** Persiste a estação inteira, incluindo a lista de operadores permitidos. */
  save(workstation: Workstation): Promise<Workstation>;
  /** Grava só o "visto por último" (chamado a cada acesso do terminal). */
  touchLastSeen(id: string): Promise<void>;
}
