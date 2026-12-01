import { TokenType } from '@/core/enums/token-type';
import { IEncrypter } from '../../cryptography/encrypter';
import { inject, injectable } from 'tsyringe';

interface IGenerateTokenUseCaseRequest {
  userId: string;
  type: TokenType;
  version?: number;
  workstationId?: string;
}

interface IGenerateTokenUseCaseResponse {
  token: string;
  expiresAt: Date;
}

@injectable()
export class GenerateTokenUseCase {
  constructor(@inject('encrypter') private readonly encrypter: IEncrypter) {}

  execute({ userId, type, version, workstationId }: IGenerateTokenUseCaseRequest): IGenerateTokenUseCaseResponse {
    const { token, expiresAt } = this.encrypter.encrypt({
      type,
      sub: userId,
      version,
      workstationId,
    });

    return {
      token,
      expiresAt,
    };
  }
}
