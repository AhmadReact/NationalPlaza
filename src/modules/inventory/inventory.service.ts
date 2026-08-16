import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  StockMovementReason,
  StockMovementType,
} from '../../generated/prisma/client';
import { ApiResponse } from '../../common/response/api-response.helper';
import { AuthenticatedUser } from '../auth/interfaces/jwt-payload.interface';
import {
  AdjustStockDto,
  InventoryProductSummaryDto,
  InventoryStockResponseDto,
  LowStockAlertResponseDto,
  QueryLowStockDto,
  QueryStockHistoryDto,
  StockMovementResponseDto,
  TransferStockDto,
  UpdateLowStockThresholdDto,
} from './dto/inventory.dto';
import {
  InventoryProduct,
  InventoryRepository,
  StockMovementWithRelations,
} from './repositories/inventory.repository';
import { WarehousesService } from '../warehouses/warehouses.service';

@Injectable()
export class InventoryService {
  constructor(
    private readonly inventoryRepository: InventoryRepository,
    private readonly warehousesService: WarehousesService,
  ) {}

  async getStock(productId: string) {
    const product = await this.requireProduct(productId);
    return ApiResponse.success(
      this.toStockResponse(product),
      'Inventory stock fetched successfully',
    );
  }

  async increase(
    productId: string,
    dto: AdjustStockDto,
    user: AuthenticatedUser,
  ) {
    return this.adjust(productId, StockMovementType.INCREASE, dto, user);
  }

  async decrease(
    productId: string,
    dto: AdjustStockDto,
    user: AuthenticatedUser,
  ) {
    return this.adjust(productId, StockMovementType.DECREASE, dto, user);
  }

  async updateThreshold(productId: string, dto: UpdateLowStockThresholdDto) {
    await this.requireProduct(productId);
    const product = await this.inventoryRepository.updateLowStockThreshold(
      productId,
      dto.lowStock,
    );
    return ApiResponse.updated(
      this.toStockResponse(product),
      'Low stock threshold updated successfully',
    );
  }

  async listHistory(query: QueryStockHistoryDto = {}) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const { items, total } = await this.inventoryRepository.findHistory({
      page,
      limit,
      productId: query.productId,
      warehouseId: query.warehouseId,
      type: query.type,
      reason: query.reason,
    });

    return ApiResponse.paginated(
      items.map((item) => this.toMovementResponse(item, true)),
      { page, limit, total },
      'Stock history fetched successfully',
    );
  }

  async listProductHistory(
    productId: string,
    query: QueryStockHistoryDto = {},
  ) {
    await this.requireProduct(productId);

    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const { items, total } = await this.inventoryRepository.findHistory({
      page,
      limit,
      productId,
      warehouseId: query.warehouseId,
      type: query.type,
      reason: query.reason,
    });

    return ApiResponse.paginated(
      items.map((item) => this.toMovementResponse(item)),
      { page, limit, total },
      'Product stock history fetched successfully',
    );
  }

  async listLowStock(query: QueryLowStockDto = {}) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const { items, total } = await this.inventoryRepository.findLowStock({
      page,
      limit,
      search: query.search?.trim(),
    });

    const alerts: LowStockAlertResponseDto[] = items.map((product) => ({
      product: this.toProductSummary(product),
      deficit: Math.max(product.lowStock - product.stock, 0),
    }));

    return ApiResponse.paginated(
      alerts,
      { page, limit, total },
      'Low stock alerts fetched successfully',
    );
  }

  async getLowStockSummary() {
    const summary = await this.inventoryRepository.getLowStockSummary();
    return ApiResponse.success(
      summary,
      'Low stock summary fetched successfully',
    );
  }

  async transfer(dto: TransferStockDto, user: AuthenticatedUser) {
    try {
      const result = await this.inventoryRepository.transferStock({
        productId: dto.productId,
        fromWarehouseId: dto.fromWarehouseId,
        toWarehouseId: dto.toWarehouseId,
        quantity: dto.quantity,
        notes: dto.notes?.trim() || null,
        createdById: user.id,
      });

      return ApiResponse.updated(
        {
          ...this.toStockResponse(result.product),
          fromMovement: this.toMovementResponse(result.fromMovement),
          toMovement: this.toMovementResponse(result.toMovement),
        },
        'Stock transferred successfully',
      );
    } catch (error) {
      this.rethrowStockError(error);
    }
  }

  async listProductWarehouses(productId: string) {
    await this.requireProduct(productId);
    return this.warehousesService.listProductWarehouses(productId);
  }

  private async adjust(
    productId: string,
    type: StockMovementType,
    dto: AdjustStockDto,
    user: AuthenticatedUser,
  ) {
    try {
      const { product, movement, warehouseStock } =
        await this.inventoryRepository.adjustStock({
          productId,
          warehouseId: dto.warehouseId,
          type,
          quantity: dto.quantity,
          reason: dto.reason ?? StockMovementReason.MANUAL,
          notes: dto.notes?.trim() || null,
          createdById: user.id,
          referenceType: 'MANUAL',
        });

      return ApiResponse.updated(
        {
          ...this.toStockResponse(product),
          warehouseStock,
          warehouseId: movement.warehouseId,
          movement: this.toMovementResponse(movement),
        },
        type === StockMovementType.INCREASE
          ? 'Stock increased successfully'
          : 'Stock decreased successfully',
      );
    } catch (error) {
      this.rethrowStockError(error);
    }
  }

  private rethrowStockError(error: unknown): never {
    if (error instanceof Error) {
      if (error.message === 'PRODUCT_NOT_FOUND') {
        throw new NotFoundException('Product not found');
      }
      if (error.message === 'WAREHOUSE_NOT_FOUND') {
        throw new NotFoundException('Warehouse not found or inactive');
      }
      if (error.message === 'NO_DEFAULT_WAREHOUSE') {
        throw new BadRequestException(
          'No default warehouse configured. Create one and mark it as default.',
        );
      }
      if (error.message === 'INSUFFICIENT_STOCK') {
        throw new BadRequestException(
          'Insufficient stock in the selected warehouse',
        );
      }
      if (error.message === 'SAME_WAREHOUSE') {
        throw new BadRequestException(
          'Source and destination warehouses must be different',
        );
      }
    }
    throw error;
  }

  private async requireProduct(productId: string): Promise<InventoryProduct> {
    const product = await this.inventoryRepository.findProduct(productId);
    if (!product) {
      throw new NotFoundException('Product not found');
    }
    return product;
  }

  private toStockResponse(
    product: InventoryProduct,
  ): InventoryStockResponseDto {
    const isLowStock = product.stock <= product.lowStock;
    return {
      product: this.toProductSummary(product),
      stock: product.stock,
      lowStock: product.lowStock,
      isLowStock,
      deficit: isLowStock ? Math.max(product.lowStock - product.stock, 0) : 0,
    };
  }

  private toProductSummary(
    product: InventoryProduct,
  ): InventoryProductSummaryDto {
    return {
      id: product.id,
      name: product.name,
      slug: product.slug,
      sku: product.sku,
      status: product.status,
      stock: product.stock,
      lowStock: product.lowStock,
      isLowStock: product.stock <= product.lowStock,
    };
  }

  private toMovementResponse(
    movement: StockMovementWithRelations,
    includeProduct = false,
  ): StockMovementResponseDto {
    return {
      id: movement.id,
      productId: movement.productId,
      warehouseId: movement.warehouseId,
      warehouse: movement.warehouse,
      type: movement.type,
      reason: movement.reason,
      quantity: movement.quantity,
      previousStock: movement.previousStock,
      newStock: movement.newStock,
      notes: movement.notes,
      referenceType: movement.referenceType,
      referenceId: movement.referenceId,
      createdBy: movement.createdBy
        ? {
            id: movement.createdBy.id,
            firstName: movement.createdBy.firstName,
            lastName: movement.createdBy.lastName,
            email: movement.createdBy.email,
          }
        : null,
      ...(includeProduct && movement.product
        ? { product: this.toProductSummary(movement.product) }
        : {}),
      createdAt: movement.createdAt,
    };
  }
}
