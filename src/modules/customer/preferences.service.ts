import { Injectable } from '@nestjs/common';
import {
  CustomerPreference,
  Prisma,
} from '../../generated/prisma/client';
import { ApiResponse } from '../../common/response/api-response.helper';
import {
  PreferencesResponseDto,
  UpdatePreferencesDto,
} from './dto/preferences.dto';
import { PreferenceRepository } from './repositories/preference.repository';

@Injectable()
export class PreferencesService {
  constructor(private readonly preferenceRepository: PreferenceRepository) {}

  async get(userId: string) {
    const preference = await this.preferenceRepository.getOrCreate(userId);
    return ApiResponse.success(
      this.toPreferencesResponse(preference),
      'Preferences fetched successfully',
    );
  }

  async update(userId: string, dto: UpdatePreferencesDto) {
    await this.preferenceRepository.getOrCreate(userId);

    const data: Prisma.CustomerPreferenceUpdateInput = {};

    if (dto.newsletter !== undefined) {
      data.newsletter = dto.newsletter;
    }
    if (dto.emailNotifications !== undefined) {
      data.emailNotifications = dto.emailNotifications;
    }
    if (dto.smsNotifications !== undefined) {
      data.smsNotifications = dto.smsNotifications;
    }
    if (dto.pushNotifications !== undefined) {
      data.pushNotifications = dto.pushNotifications;
    }
    if (dto.language !== undefined) {
      data.language = dto.language;
    }
    if (dto.currency !== undefined) {
      data.currency = dto.currency;
    }
    if (dto.timezone !== undefined) {
      data.timezone = dto.timezone?.trim() || null;
    }

    const preference = await this.preferenceRepository.updateForUser(
      userId,
      data,
    );

    return ApiResponse.updated(
      this.toPreferencesResponse(preference),
      'Preferences updated successfully',
    );
  }

  private toPreferencesResponse(
    preference: CustomerPreference,
  ): PreferencesResponseDto {
    return {
      id: preference.id,
      newsletter: preference.newsletter,
      emailNotifications: preference.emailNotifications,
      smsNotifications: preference.smsNotifications,
      pushNotifications: preference.pushNotifications,
      language: preference.language,
      currency: preference.currency,
      timezone: preference.timezone,
      createdAt: preference.createdAt,
      updatedAt: preference.updatedAt,
    };
  }
}
