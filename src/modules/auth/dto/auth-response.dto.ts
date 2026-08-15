import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Permission, UserStatus } from '../../../generated/prisma/client';

export class UserResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  email!: string;

  @ApiProperty()
  firstName!: string;

  @ApiProperty()
  lastName!: string;

  @ApiPropertyOptional()
  phone?: string | null;

  @ApiPropertyOptional()
  avatar?: string | null;

  @ApiProperty({ example: 'SALES', description: 'Role slug' })
  role!: string;

  @ApiProperty({ format: 'uuid' })
  roleId!: string;

  @ApiProperty()
  roleName!: string;

  @ApiProperty({ enum: Permission, isArray: true })
  rolePermissions!: Permission[];

  @ApiProperty({ enum: Permission, isArray: true })
  extraPermissions!: Permission[];

  @ApiProperty({
    enum: Permission,
    isArray: true,
    description: 'Effective permissions (role + extras)',
  })
  permissions!: Permission[];

  @ApiProperty({ enum: UserStatus })
  status!: UserStatus;

  @ApiProperty()
  isEmailVerified!: boolean;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}

export class AuthTokensDto {
  @ApiProperty()
  accessToken!: string;

  @ApiProperty()
  refreshToken!: string;

  @ApiProperty({ example: 'Bearer' })
  tokenType!: string;

  @ApiProperty({ example: 900, description: 'Access token TTL in seconds' })
  expiresIn!: number;
}

export class AuthResponseDto {
  @ApiProperty({ type: UserResponseDto })
  user!: UserResponseDto;

  @ApiProperty({ type: AuthTokensDto })
  tokens!: AuthTokensDto;
}
