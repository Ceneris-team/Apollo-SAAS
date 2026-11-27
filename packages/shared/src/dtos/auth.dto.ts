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
    sedeId: string | null;
    areaId: string | null;
    companySubdomain: string | null;
    debeCambiarPassword: boolean;
  };
}

export interface JwtPayload {
  sub: string;
  sid: string;
  role: UserRole;
  tenantId: string | null;
  siteId: string | null;
  positionId: string | null;
  tokenUse: 'access';
}
