import { UserRole } from '../enums/roles.enum';

export interface LoginRequestDto {
  username: string;
  password: string;
  companySubdomain?: string;
}

export interface AuthResponseDto {
  expiresAt: string;
  user: {
    id: string;
    username: string;
    email: string | null;
    role: UserRole;
    tenantId: string | null;
    companySubdomain: string | null;
    debeCambiarPassword: boolean;
  };
}

export interface JwtPayload {
  sub: string;
  email: string;
  role: UserRole;
  tenantId: string;
}
