import { Workstation } from "@/modules/core/entities/workstation";

export class WorkstationPresenter {
  static toHttp(workstation: Workstation) {
    return {
      id: workstation.id,
      name: workstation.name,
      modules: workstation.modules,
      operatorIds: workstation.operatorIds,
      paired: workstation.isPaired,
      pairedAt: workstation.pairedAt,
      lastSeenAt: workstation.lastSeenAt,
      // Há um código gerado e ainda não usado (o código em si só aparece na hora em que é gerado).
      pairingCodeExpiresAt: workstation.isPairingCodeValid() ? workstation.pairingCodeExpiresAt : null,
      createdAt: workstation.createdAt,
    };
  }

  /** O que o computador da estação vê sobre si mesmo. */
  static toTerminal(workstation: Workstation, establishmentName: string, modules: string[]) {
    return { id: workstation.id, name: workstation.name, establishmentName, modules };
  }
}
