import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import { ApiResponse } from '../../common/response/api-response.helper';
import { Role, User, UserStatus } from '../../generated/prisma/client';
import { getPermissionsForRole } from '../auth/rbac/role-permissions';
import { CreateUserDto } from './dto/create-user.dto';
import { QueryUsersDto } from './dto/query-users.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UserResponseDto } from './dto/user-response.dto';
import { UserRepository } from './repositories/user.repository';

@Injectable()
export class UsersService {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly configService: ConfigService,
  ) {}

  async create(dto: CreateUserDto) {
    const email = dto.email.toLowerCase().trim();
    const existing = await this.userRepository.findByEmail(email);

    if (existing) {
      throw new ConflictException('Email is already registered');
    }

    const passwordHash = await this.hashPassword(dto.password);

    const user = await this.userRepository.create({
      email,
      passwordHash,
      firstName: dto.firstName.trim(),
      lastName: dto.lastName.trim(),
      phone: dto.phone?.trim() || null,
      avatar: dto.avatar?.trim() || null,
      role: dto.role ?? Role.CUSTOMER,
      status: dto.status ?? UserStatus.ACTIVE,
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
      role: query.role,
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

  async update(id: string, dto: UpdateUserDto) {
    await this.requireUser(id);

    if (dto.email) {
      const email = dto.email.toLowerCase().trim();
      const existing = await this.userRepository.findByEmail(email);
      if (existing && existing.id !== id) {
        throw new ConflictException('Email is already registered');
      }
    }

    const data: Parameters<UserRepository['update']>[1] = {};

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
    if (dto.role !== undefined) {
      data.role = dto.role;
    }
    if (dto.status !== undefined) {
      data.status = dto.status;
    }
    if (dto.password) {
      data.passwordHash = await this.hashPassword(dto.password);
    }

    const user = await this.userRepository.update(id, data);

    return ApiResponse.updated(
      this.toUserResponse(user),
      'User updated successfully',
    );
  }

  async remove(id: string) {
    await this.requireUser(id);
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

  toUserResponse(user: User): UserResponseDto {
    return {
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      phone: user.phone,
      avatar: user.avatar,
      role: user.role,
      permissions: getPermissionsForRole(user.role),
      status: user.status,
      isEmailVerified: user.isEmailVerified,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }

  private async requireUser(id: string): Promise<User> {
    const user = await this.userRepository.findById(id);
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return user;
  }

  private async hashPassword(password: string): Promise<string> {
    const rounds = this.configService.getOrThrow<number>(
      'auth.bcryptSaltRounds',
    );
    return bcrypt.hash(password, rounds);
  }
}
