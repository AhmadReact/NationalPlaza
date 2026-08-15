import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Address, Prisma } from '../../generated/prisma/client';
import { ApiResponse } from '../../common/response/api-response.helper';
import {
  AddressResponseDto,
  CreateAddressDto,
  UpdateAddressDto,
} from './dto/address.dto';
import { AddressRepository } from './repositories/address.repository';

@Injectable()
export class AddressesService {
  constructor(private readonly addressRepository: AddressRepository) {}

  async findAll(userId: string) {
    const addresses = await this.addressRepository.findAllForUser(userId);
    return ApiResponse.success(
      addresses.map((address) => this.toResponse(address)),
      'Addresses fetched successfully',
    );
  }

  async findOne(userId: string, addressId: string) {
    const address = await this.requireAddress(userId, addressId);
    return ApiResponse.success(
      this.toResponse(address),
      'Address fetched successfully',
    );
  }

  async create(userId: string, dto: CreateAddressDto) {
    const existingCount = await this.addressRepository.countForUser(userId);
    const makeDefault = dto.isDefault === true || existingCount === 0;

    if (makeDefault) {
      await this.addressRepository.clearDefaultForUser(userId);
    }

    const address = await this.addressRepository.create({
      label: dto.label?.trim() || null,
      fullName: dto.fullName.trim(),
      phone: dto.phone?.trim() || null,
      line1: dto.line1.trim(),
      line2: dto.line2?.trim() || null,
      city: dto.city.trim(),
      state: dto.state?.trim() || null,
      postalCode: dto.postalCode.trim(),
      country: dto.country?.trim().toUpperCase() || 'US',
      isDefault: makeDefault,
      user: { connect: { id: userId } },
    });

    return ApiResponse.created(
      this.toResponse(address),
      'Address created successfully',
    );
  }

  async update(userId: string, addressId: string, dto: UpdateAddressDto) {
    const existing = await this.requireAddress(userId, addressId);

    if (
      dto.label === undefined &&
      dto.fullName === undefined &&
      dto.phone === undefined &&
      dto.line1 === undefined &&
      dto.line2 === undefined &&
      dto.city === undefined &&
      dto.state === undefined &&
      dto.postalCode === undefined &&
      dto.country === undefined &&
      dto.isDefault === undefined
    ) {
      throw new BadRequestException('No fields provided to update');
    }

    if (dto.isDefault === true) {
      await this.addressRepository.clearDefaultForUser(userId);
    }

    const data: Prisma.AddressUpdateInput = {};

    if (dto.label !== undefined) {
      data.label = dto.label?.trim() || null;
    }
    if (dto.fullName !== undefined) {
      data.fullName = dto.fullName.trim();
    }
    if (dto.phone !== undefined) {
      data.phone = dto.phone?.trim() || null;
    }
    if (dto.line1 !== undefined) {
      data.line1 = dto.line1.trim();
    }
    if (dto.line2 !== undefined) {
      data.line2 = dto.line2?.trim() || null;
    }
    if (dto.city !== undefined) {
      data.city = dto.city.trim();
    }
    if (dto.state !== undefined) {
      data.state = dto.state?.trim() || null;
    }
    if (dto.postalCode !== undefined) {
      data.postalCode = dto.postalCode.trim();
    }
    if (dto.country !== undefined) {
      data.country = dto.country.trim().toUpperCase();
    }
    if (dto.isDefault !== undefined) {
      data.isDefault = dto.isDefault;
    }

    const address = await this.addressRepository.update(existing.id, data);

    if (existing.isDefault && dto.isDefault === false) {
      await this.addressRepository.promoteLatestDefault(userId);
      const refreshed = await this.requireAddress(userId, addressId);
      return ApiResponse.updated(
        this.toResponse(refreshed),
        'Address updated successfully',
      );
    }

    return ApiResponse.updated(
      this.toResponse(address),
      'Address updated successfully',
    );
  }

  async remove(userId: string, addressId: string) {
    const existing = await this.requireAddress(userId, addressId);
    await this.addressRepository.softDelete(existing.id);

    if (existing.isDefault) {
      await this.addressRepository.promoteLatestDefault(userId);
    }

    return ApiResponse.deleted('Address deleted successfully');
  }

  async setDefault(userId: string, addressId: string) {
    await this.requireAddress(userId, addressId);
    const address = await this.addressRepository.setDefault(userId, addressId);

    return ApiResponse.updated(
      this.toResponse(address),
      'Default address updated successfully',
    );
  }

  private async requireAddress(
    userId: string,
    addressId: string,
  ): Promise<Address> {
    const address = await this.addressRepository.findByIdForUser(
      addressId,
      userId,
    );
    if (!address) {
      throw new NotFoundException('Address not found');
    }
    return address;
  }

  private toResponse(address: Address): AddressResponseDto {
    return {
      id: address.id,
      label: address.label,
      fullName: address.fullName,
      phone: address.phone,
      line1: address.line1,
      line2: address.line2,
      city: address.city,
      state: address.state,
      postalCode: address.postalCode,
      country: address.country,
      isDefault: address.isDefault,
      createdAt: address.createdAt,
      updatedAt: address.updatedAt,
    };
  }
}
