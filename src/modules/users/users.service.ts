import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import { Permission, Prisma, UserStatus } from '../../generated/prisma/client';
import { ApiResponse } from '../../common/response/api-response.helper';
import {
  getEffectivePermissions,
  SYSTEM_ROLE,
} from '../auth/rbac/role-permissions';
import { RoleRepository } from '../roles/repositories/role.repository';
import { CreateUserDto } from './dto/create-user.dto';
import { QueryUsersDto } from './dto/query-users.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UserResponseDto } from './dto/user-response.dto';
import {
  UserRepository,
  UserWithRbac,
} from './repositories/user.repository';

@Injectable()
export class UsersService {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly roleRepository: RoleRepository,
    private readonly configService: ConfigService,
  ) {}

  async create(dto: CreateUserDto, grantedById?: string) {
    const email = dto.email.toLowerCase().trim();
    const existing = await this.userRepository.findByEmail(email);

    if (existing) {
      throw new ConflictException('Email is already registered');
    }

    const role = await this.requireRole(dto.roleId);
    const passwordHash = await this.hashPassword(dto.password);
    const extraPermissions = this.uniquePermissions(dto.extraPermissions);

    const user = await this.userRepository.create({
      email,
      passwordHash,
      firstName: dto.firstName.trim(),
      lastName: dto.lastName.trim(),
      phone: dto.phone?.trim() || null,
      avatar: dto.avatar?.trim() || null,
      role: { connect: { id: role.id } },
      status: dto.status ?? UserStatus.ACTIVE,
      extraPermissions:
        extraPermissions.length > 0
          ? {
              create: extraPermissions.map((permission) => ({
                permission,
                ...(grantedById
                  ? { grantedBy: { connect: { id: grantedById } } }
                  : {}),
              })),
            }
          : undefined,
    });

    return ApiResponse.created(
      this.toUserResponse(user),
      'User created successfully',
    );
  }

  async findAll(query: QueryUsersDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const { items, total } = await this.userRepository.findPaginated({
      page,
      limit,
      search: query.search?.trim(),
      roleId: query.roleId,
      roleSlug: query.role?.trim(),
      status: query.status,
    });

    return ApiResponse.paginated(
      items.map((user) => this.toUserResponse(user)),
      { page, limit, total },
      'Users fetched successfully',
    );
  }

  async findOne(id: string) {
    const user = await this.requireUser(id);
    return ApiResponse.success(
      this.toUserResponse(user),
      'User fetched successfully',
    );
  }

  async update(id: string, dto: UpdateUserDto, grantedById?: string) {
    const existing = await this.requireUser(id);

    if (dto.email) {
      const email = dto.email.toLowerCase().trim();
      const duplicate = await this.userRepository.findByEmail(email);
      if (duplicate && duplicate.id !== id) {
        throw new ConflictException('Email is already registered');
      }
    }

    if (dto.roleId && dto.roleId !== existing.roleId) {
      await this.requireRole(dto.roleId);
      await this.assertNotLastAdmin(existing, dto.roleId);
    }

    const data: Prisma.UserUpdateInput = {};

    if (dto.firstName !== undefined) {
      data.firstName = dto.firstName.trim();
    }
    if (dto.lastName !== undefined) {
      data.lastName = dto.lastName.trim();
    }
    if (dto.email !== undefined) {
      data.email = dto.email.toLowerCase().trim();
    }
    if (dto.phone !== undefined) {
      data.phone = dto.phone?.trim() || null;
    }
    if (dto.avatar !== undefined) {
      data.avatar = dto.avatar?.trim() || null;
    }
    if (dto.roleId !== undefined) {
      data.role = { connect: { id: dto.roleId } };
    }
    if (dto.status !== undefined) {
      data.status = dto.status;
    }
    if (dto.password) {
      data.passwordHash = await this.hashPassword(dto.password);
    }

    let user =
      Object.keys(data).length > 0
        ? await this.userRepository.update(id, data)
        : existing;

    if (dto.extraPermissions !== undefined) {
      user = await this.userRepository.replaceExtraPermissions(
        id,
        this.uniquePermissions(dto.extraPermissions),
        grantedById,
      );
    }

    return ApiResponse.updated(
      this.toUserResponse(user),
      'User updated successfully',
    );
  }

  async setExtraPermissions(
    id: string,
    permissions: Permission[],
    grantedById?: string,
  ) {
    await this.requireUser(id);
    const user = await this.userRepository.replaceExtraPermissions(
      id,
      this.uniquePermissions(permissions),
      grantedById,
    );
    return ApiResponse.updated(
      this.toUserResponse(user),
      'Extra permissions updated successfully',
    );
  }

  async remove(id: string) {
    const user = await this.requireUser(id);
    await this.assertNotLastAdmin(user);
    await this.userRepository.softDelete(id);
    return ApiResponse.deleted('User deleted successfully');
  }

  async restore(id: string) {
    const user = await this.userRepository.findByIdIncludingDeleted(id);
    if (!user) {
      throw new NotFoundException('User not found');
    }
    if (!user.deletedAt) {
      return ApiResponse.updated(
        this.toUserResponse(user),
        'User is not deleted',
      );
    }

    const restored = await this.userRepository.restore(id);
    return ApiResponse.updated(
      this.toUserResponse(restored),
      'User restored successfully',
    );
  }

  toUserResponse(user: UserWithRbac): UserResponseDto {
    const rolePermissions = user.role.permissions.map((row) => row.permission);
    const extraPermissions = user.extraPermissions.map((row) => row.permission);

    return {
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      phone: user.phone,
      avatar: user.avatar,
      role: user.role.slug,
      roleId: user.roleId,
      roleName: user.role.name,
      rolePermissions,
      extraPermissions,
      permissions: getEffectivePermissions({
        roleSlug: user.role.slug,
        rolePermissions,
        extraPermissions,
      }),
      status: user.status,
      isEmailVerified: user.isEmailVerified,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }

  private async requireUser(id: string): Promise<UserWithRbac> {
    const user = await this.userRepository.findById(id);
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return user;
  }

  private async requireRole(roleId?: string) {
    const role = roleId
      ? await this.roleRepository.findById(roleId)
      : await this.roleRepository.findDefault();

    if (!role) {
      throw roleId
        ? new NotFoundException('Role not found')
        : new BadRequestException('Default role is not configured');
    }

    return role;
  }

  private async assertNotLastAdmin(
    user: UserWithRbac,
    nextRoleId?: string,
  ): Promise<void> {
    if (user.role.slug !== SYSTEM_ROLE.ADMIN) {
      return;
    }

    if (nextRoleId && nextRoleId === user.roleId) {
      return;
    }

    const adminCount = await this.userRepository.countActiveByRoleSlug(
      SYSTEM_ROLE.ADMIN,
    );
    if (adminCount <= 1) {
      throw new BadRequestException(
        'Cannot change or remove the last remaining Admin user',
      );
    }
  }

  private uniquePermissions(permissions?: Permission[]): Permission[] {
    return [...new Set(permissions ?? [])];
  }

  private async hashPassword(password: string): Promise<string> {
    const rounds = this.configService.getOrThrow<number>(
      'auth.bcryptSaltRounds',
    );
    return bcrypt.hash(password, rounds);
  }
}
