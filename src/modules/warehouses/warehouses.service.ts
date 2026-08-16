import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Warehouse } from '../../generated/prisma/client';
import { ApiResponse } from '../../common/response/api-response.helper';
import {
  CreateWarehouseDto,
  ProductWarehouseStockDto,
  QueryWarehousesDto,
  UpdateWarehouseDto,
  WarehouseResponseDto,
  WarehouseStockItemDto,
} from './dto/warehouse.dto';
import {
  WarehouseRepository,
  WarehouseWithStats,
} from './repositories/warehouse.repository';

@Injectable()
export class WarehousesService {
  constructor(private readonly warehouseRepository: WarehouseRepository) {}

  async list(query: QueryWarehousesDto = {}) {
    const items = await this.warehouseRepository.findAll(
      query.activeOnly ?? false,
    );
    return ApiResponse.success(
      items.map((item) => this.toResponse(item)),
      'Warehouses fetched successfully',
    );
  }

  async findOne(id: string) {
    await this.requireWarehouse(id);
    const items = await this.warehouseRepository.findAll(false);
    const match = items.find((w) => w.id === id);
    if (!match) {
      throw new NotFoundException('Warehouse not found');
    }

    return ApiResponse.success(
      this.toResponse(match),
      'Warehouse fetched successfully',
    );
  }

  async create(dto: CreateWarehouseDto) {
    const code = dto.code.trim().toUpperCase();
    const existing = await this.warehouseRepository.findByCode(code);
    if (existing) {
      throw new ConflictException(`Warehouse code "${code}" already exists`);
    }

    const makeDefault = dto.isDefault === true;
    const warehouse = await this.warehouseRepository.createWithDefaultFlag(
      {
        code,
        name: dto.name.trim(),
        description: dto.description?.trim() || null,
        phone: dto.phone?.trim() || null,
        email: dto.email?.trim() || null,
        line1: dto.line1?.trim() || null,
        line2: dto.line2?.trim() || null,
        city: dto.city?.trim() || null,
        state: dto.state?.trim() || null,
        postalCode: dto.postalCode?.trim() || null,
        country: (dto.country ?? 'US').trim().toUpperCase(),
        isActive: dto.isActive ?? true,
      },
      makeDefault,
    );

    return ApiResponse.created(
      this.toResponse(warehouse),
      'Warehouse created successfully',
    );
  }

  async update(id: string, dto: UpdateWarehouseDto) {
    const existing = await this.requireWarehouse(id);

    if (dto.code !== undefined) {
      const code = dto.code.trim().toUpperCase();
      const conflict = await this.warehouseRepository.findByCode(code);
      if (conflict && conflict.id !== id) {
        throw new ConflictException(`Warehouse code "${code}" already exists`);
      }
    }

    if (dto.isDefault === false && existing.isDefault) {
      throw new BadRequestException(
        'Cannot unset default directly. Set another warehouse as default first.',
      );
    }

    if (dto.isActive === false && existing.isDefault) {
      throw new BadRequestException(
        'Cannot deactivate the default warehouse. Set another default first.',
      );
    }

    if (dto.isDefault === true) {
      await this.warehouseRepository.setDefault(id);
    }

    const warehouse = await this.warehouseRepository.update(id, {
      ...(dto.code !== undefined
        ? { code: dto.code.trim().toUpperCase() }
        : {}),
      ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
      ...(dto.description !== undefined
        ? { description: dto.description?.trim() || null }
        : {}),
      ...(dto.phone !== undefined ? { phone: dto.phone?.trim() || null } : {}),
      ...(dto.email !== undefined ? { email: dto.email?.trim() || null } : {}),
      ...(dto.line1 !== undefined ? { line1: dto.line1?.trim() || null } : {}),
      ...(dto.line2 !== undefined ? { line2: dto.line2?.trim() || null } : {}),
      ...(dto.city !== undefined ? { city: dto.city?.trim() || null } : {}),
      ...(dto.state !== undefined ? { state: dto.state?.trim() || null } : {}),
      ...(dto.postalCode !== undefined
        ? { postalCode: dto.postalCode?.trim() || null }
        : {}),
      ...(dto.country !== undefined
        ? { country: dto.country.trim().toUpperCase() }
        : {}),
      ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
    });

    const refreshed = await this.requireWarehouse(warehouse.id);
    return ApiResponse.updated(
      this.toResponse(refreshed),
      'Warehouse updated successfully',
    );
  }

  async setDefault(id: string) {
    await this.requireWarehouse(id);
    const warehouse = await this.warehouseRepository.setDefault(id);
    return ApiResponse.updated(
      this.toResponse(warehouse),
      'Default warehouse updated successfully',
    );
  }

  async remove(id: string) {
    const warehouse = await this.requireWarehouse(id);

    if (warehouse.isDefault) {
      throw new BadRequestException(
        'Cannot delete the default warehouse. Set another default first.',
      );
    }

    const activeCount = await this.warehouseRepository.countActive();
    if (activeCount <= 1) {
      throw new BadRequestException(
        'At least one active warehouse is required',
      );
    }

    const hasStock = await this.warehouseRepository.hasStock(id);
    if (hasStock) {
      throw new BadRequestException(
        'Cannot delete a warehouse that still has stock. Transfer stock first.',
      );
    }

    await this.warehouseRepository.softDelete(id);
    return ApiResponse.deleted('Warehouse deleted successfully');
  }

  async listStock(warehouseId: string) {
    await this.requireWarehouse(warehouseId);
    const rows = await this.warehouseRepository.listStock(warehouseId);

    const items: WarehouseStockItemDto[] = rows.map((row) => ({
      productId: row.productId,
      productName: row.product.name,
      sku: row.product.sku,
      quantity: row.quantity,
      productStock: row.product.stock,
      lowStock: row.product.lowStock,
      isLowStock: row.product.stock <= row.product.lowStock,
    }));

    return ApiResponse.success(items, 'Warehouse stock fetched successfully');
  }

  async listProductWarehouses(productId: string) {
    const rows = await this.warehouseRepository.listProductStock(productId);
    const items: ProductWarehouseStockDto[] = rows.map((row) => ({
      warehouseId: row.warehouseId,
      warehouseCode: row.warehouse.code,
      warehouseName: row.warehouse.name,
      isDefault: row.warehouse.isDefault,
      quantity: row.quantity,
    }));

    return ApiResponse.success(
      items,
      'Product warehouse stock fetched successfully',
    );
  }

  async getDefaultOrThrow(): Promise<Warehouse> {
    const warehouse = await this.warehouseRepository.findDefault();
    if (!warehouse) {
      throw new NotFoundException(
        'No default warehouse configured. Create one and mark it as default.',
      );
    }
    return warehouse;
  }

  async requireWarehouse(id: string): Promise<Warehouse> {
    const warehouse = await this.warehouseRepository.findById(id);
    if (!warehouse) {
      throw new NotFoundException('Warehouse not found');
    }
    return warehouse;
  }

  private toResponse(
    warehouse: Warehouse | WarehouseWithStats,
  ): WarehouseResponseDto {
    return {
      id: warehouse.id,
      code: warehouse.code,
      name: warehouse.name,
      description: warehouse.description,
      phone: warehouse.phone,
      email: warehouse.email,
      line1: warehouse.line1,
      line2: warehouse.line2,
      city: warehouse.city,
      state: warehouse.state,
      postalCode: warehouse.postalCode,
      country: warehouse.country,
      isDefault: warehouse.isDefault,
      isActive: warehouse.isActive,
      ...('totalUnits' in warehouse
        ? {
            totalUnits: warehouse.totalUnits ?? 0,
            productCount: warehouse.productCount ?? 0,
          }
        : {}),
      createdAt: warehouse.createdAt,
      updatedAt: warehouse.updatedAt,
    };
  }
}
