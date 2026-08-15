import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Permission, UserStatus } from '../../../generated/prisma/client';

export class UserResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  firstName!: string;

  @ApiProperty()
  lastName!: string;

  @ApiProperty()
  email!: string;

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
