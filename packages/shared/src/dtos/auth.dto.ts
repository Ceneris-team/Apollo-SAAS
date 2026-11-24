import { UserRole } from '../enums/roles.enum';

export interface LoginRequestDto {
  email: string;
  passwordHash: string;
}

export interface AuthResponseDto {
  accessToken: string;
  refreshToken: string;
  user: {
    id: string;
    email: string;
    role: UserRole;
    tenantId: string;
    companySubdomain: string;
  };
}

export interface JwtPayload {
  sub: string;
  email: string;
  role: UserRole;
  tenantId: string;
}
