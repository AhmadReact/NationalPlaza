import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DeliveryMethod, Prisma } from '../../generated/prisma/client';
import { ApiResponse } from '../../common/response/api-response.helper';
import {
  CreateDeliveryMethodDto,
  DeliveryMethodResponseDto,
  UpdateDeliveryMethodDto,
} from './dto/delivery-method.dto';
import { DeliveryMethodRepository } from './repositories/delivery-method.repository';

@Injectable()
export class DeliveryService {
  constructor(
    private readonly deliveryMethodRepository: DeliveryMethodRepository,
  ) {}

  async listPublic() {
    const methods = await this.deliveryMethodRepository.findActive();
    return ApiResponse.success(
      methods.map((method) => this.toResponse(method)),
      'Delivery methods fetched successfully',
    );
  }

  async listAll() {
    const methods = await this.deliveryMethodRepository.findAll();
    return ApiResponse.success(
      methods.map((method) => this.toResponse(method)),
      'Delivery methods fetched successfully',
    );
  }

  async create(dto: CreateDeliveryMethodDto) {
    const code = dto.code.trim().toUpperCase();
    const existing = await this.deliveryMethodRepository.findByCode(code);
    if (existing) {
      throw new ConflictException('Delivery method code already exists');
    }

    const method = await this.deliveryMethodRepository.create({
      code,
      name: dto.name.trim(),
      description: dto.description?.trim() || null,
      price: new Prisma.Decimal(dto.price),
      estimatedDaysMin: dto.estimatedDaysMin ?? null,
      estimatedDaysMax: dto.estimatedDaysMax ?? null,
      isActive: dto.isActive ?? true,
      sortOrder: dto.sortOrder ?? 0,
      quotesLiveRates: dto.quotesLiveRates ?? false,
    });

    return ApiResponse.created(
      this.toResponse(method),
      'Delivery method created successfully',
    );
  }

  async update(id: string, dto: UpdateDeliveryMethodDto) {
    await this.requireMethod(id);
    const data: Prisma.DeliveryMethodUpdateInput = {};

    if (dto.name !== undefined) data.name = dto.name.trim();
    if (dto.description !== undefined) {
      data.description = dto.description?.trim() || null;
    }
    if (dto.price !== undefined) data.price = new Prisma.Decimal(dto.price);
    if (dto.estimatedDaysMin !== undefined) {
      data.estimatedDaysMin = dto.estimatedDaysMin;
    }
    if (dto.estimatedDaysMax !== undefined) {
      data.estimatedDaysMax = dto.estimatedDaysMax;
    }
    if (dto.isActive !== undefined) data.isActive = dto.isActive;
    if (dto.sortOrder !== undefined) data.sortOrder = dto.sortOrder;
    if (dto.quotesLiveRates !== undefined) {
      data.quotesLiveRates = dto.quotesLiveRates;
    }

    const method = await this.deliveryMethodRepository.update(id, data);
    return ApiResponse.updated(
      this.toResponse(method),
      'Delivery method updated successfully',
    );
  }

  async remove(id: string) {
    await this.requireMethod(id);
    await this.deliveryMethodRepository.delete(id);
    return ApiResponse.deleted('Delivery method deleted successfully');
  }

  private async requireMethod(id: string): Promise<DeliveryMethod> {
    const method = await this.deliveryMethodRepository.findById(id);
    if (!method) {
      throw new NotFoundException('Delivery method not found');
    }
    return method;
  }

  private toResponse(method: DeliveryMethod): DeliveryMethodResponseDto {
    return {
      id: method.id,
      code: method.code,
      name: method.name,
      description: method.description,
      price: Number(method.price),
      estimatedDaysMin: method.estimatedDaysMin,
      estimatedDaysMax: method.estimatedDaysMax,
      isActive: method.isActive,
      sortOrder: method.sortOrder,
      quotesLiveRates: method.quotesLiveRates,
      createdAt: method.createdAt,
      updatedAt: method.updatedAt,
    };
  }
}
