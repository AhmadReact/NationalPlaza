import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, User } from '../../generated/prisma/client';
import { ApiResponse } from '../../common/response/api-response.helper';
import { UserRepository } from '../users/repositories/user.repository';
import { ProfileResponseDto, UpdateProfileDto } from './dto/profile.dto';

@Injectable()
export class ProfileService {
  constructor(private readonly userRepository: UserRepository) {}

  async getProfile(userId: string) {
    const user = await this.requireUser(userId);
    return ApiResponse.success(
      this.toProfileResponse(user),
      'Profile fetched successfully',
    );
  }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    await this.requireUser(userId);

    if (
      dto.firstName === undefined &&
      dto.lastName === undefined &&
      dto.phone === undefined &&
      dto.avatar === undefined
    ) {
      throw new BadRequestException('No fields provided to update');
    }

    const data: Prisma.UserUpdateInput = {};

    if (dto.firstName !== undefined) {
      data.firstName = dto.firstName.trim();
    }
    if (dto.lastName !== undefined) {
      data.lastName = dto.lastName.trim();
    }
    if (dto.phone !== undefined) {
      data.phone = dto.phone?.trim() || null;
    }
    if (dto.avatar !== undefined) {
      data.avatar = dto.avatar?.trim() || null;
    }

    const user = await this.userRepository.update(userId, data);

    return ApiResponse.updated(
      this.toProfileResponse(user),
      'Profile updated successfully',
    );
  }

  private async requireUser(userId: string): Promise<User> {
    const user = await this.userRepository.findById(userId);
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return user;
  }

  private toProfileResponse(user: User): ProfileResponseDto {
    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      phone: user.phone,
      avatar: user.avatar,
      isEmailVerified: user.isEmailVerified,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }
}
