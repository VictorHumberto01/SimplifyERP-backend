import { ModuleKey } from "@prisma/client";

export interface ISignupDto {
  ownerName: string;
  email: string;
  password: string;
  establishmentName: string;
  establishmentDocument?: string | null;
  modules?: ModuleKey[];
  userAgent?: string | null;
  ip?: string | null;
}
