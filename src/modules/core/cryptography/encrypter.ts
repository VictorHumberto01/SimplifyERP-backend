import { TokenType } from '@/core/enums/token-type';

export interface IEncryptRequest {
  sub: string;
  type: TokenType;
  version?: number;
  /** Sessão de operador aberta num terminal: a estação em que ele entrou. */
  workstationId?: string;
}

export interface IEncryptResponse {
  token: string;
  expiresAt: Date;
}

export interface IDecryptRequest {
  token: string;
}

export interface IDecryptResponse {
  sub: string;
  type: TokenType;
  version?: number;
  workstationId?: string;
}

export interface IEncrypter {
  encrypt: (obj: IEncryptRequest) => IEncryptResponse;
  decrypt: (obj: IDecryptRequest) => IDecryptResponse;
}
