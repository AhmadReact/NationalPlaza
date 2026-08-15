import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ProductSpecification } from '../../generated/prisma/client';
import { ApiResponse } from '../../common/response/api-response.helper';
import { ProductSpecificationResponseDto } from './dto/product-specification-response.dto';
import {
  CreateProductSpecificationDto,
  CreateProductSpecificationsBulkDto,
  ReorderProductSpecificationsDto,
  ReplaceProductSpecificationsDto,
  UpdateProductSpecificationDto,
} from './dto/product-specification.dto';
import { ProductSpecificationRepository } from './repositories/product-specification.repository';
import { ProductRepository } from './repositories/product.repository';

const MAX_SPECS_PER_PRODUCT = 50;

@Injectable()
export class ProductSpecificationsService {
  constructor(
    private readonly specificationRepository: ProductSpecificationRepository,
    private readonly productRepository: ProductRepository,
  ) {}

  async create(productId: string, dto: CreateProductSpecificationDto) {
    await this.requireProduct(productId);

    const name = this.normalizeName(dto.name);
    const value = this.normalizeValue(dto.value);
    await this.ensureNameAvailable(productId, name);

    const sortOrder =
      dto.sortOrder ??
      (await this.specificationRepository.getNextSortOrder(productId));

    try {
      const specification = await this.specificationRepository.create({
        name,
        value,
        sortOrder,
        product: { connect: { id: productId } },
      });

      return ApiResponse.created(
        this.toResponse(specification),
        'Product specification created successfully',
      );
    } catch (error) {
      this.specificationRepository.assertUniqueConstraint(error);
      throw error;
    }
  }

  async createMany(productId: string, dto: CreateProductSpecificationsBulkDto) {
    await this.requireProduct(productId);
    this.assertNoDuplicateNames(dto.items.map((item) => item.name));

    const existing = await this.specificationRepository.findByProductId(
      productId,
    );
    if (existing.length + dto.items.length > MAX_SPECS_PER_PRODUCT) {
      throw new BadRequestException(
        `A product can have at most ${MAX_SPECS_PER_PRODUCT} specifications`,
      );
    }

    let nextSort =
      await this.specificationRepository.getNextSortOrder(productId);
    const created: ProductSpecification[] = [];

    for (const item of dto.items) {
      const name = this.normalizeName(item.name);
      const value = this.normalizeValue(item.value);
      await this.ensureNameAvailable(productId, name);

      const sortOrder = item.sortOrder ?? nextSort;
      const specification = await this.specificationRepository.create({
        name,
        value,
        sortOrder,
        product: { connect: { id: productId } },
      });
      created.push(specification);
      nextSort = Math.max(nextSort, sortOrder + 1);
    }

    return ApiResponse.created(
      created.map((specification) => this.toResponse(specification)),
      'Product specifications created successfully',
    );
  }

  async findAll(productId: string) {
    await this.requireProduct(productId);
    const specifications =
      await this.specificationRepository.findByProductId(productId);

    return ApiResponse.success(
      specifications.map((specification) => this.toResponse(specification)),
      'Product specifications fetched successfully',
    );
  }

  async replaceAll(productId: string, dto: ReplaceProductSpecificationsDto) {
    await this.requireProduct(productId);
    this.assertNoDuplicateNames(dto.items.map((item) => item.name));

    if (dto.items.length > MAX_SPECS_PER_PRODUCT) {
      throw new BadRequestException(
        `A product can have at most ${MAX_SPECS_PER_PRODUCT} specifications`,
      );
    }

    const items = dto.items.map((item, index) => ({
      name: this.normalizeName(item.name),
      value: this.normalizeValue(item.value),
      sortOrder: item.sortOrder ?? index,
    }));

    const specifications = await this.specificationRepository.replaceAll(
      productId,
      items,
    );

    return ApiResponse.updated(
      specifications.map((specification) => this.toResponse(specification)),
      'Product specifications replaced successfully',
    );
  }

  async update(
    productId: string,
    specificationId: string,
    dto: UpdateProductSpecificationDto,
  ) {
    await this.requireProduct(productId);
    const existing = await this.requireSpecification(
      productId,
      specificationId,
    );

    if (
      dto.name === undefined &&
      dto.value === undefined &&
      dto.sortOrder === undefined
    ) {
      throw new BadRequestException('No fields provided to update');
    }

    const data: {
      name?: string;
      value?: string;
      sortOrder?: number;
    } = {};

    if (dto.name !== undefined) {
      const name = this.normalizeName(dto.name);
      await this.ensureNameAvailable(productId, name, existing.id);
      data.name = name;
    }

    if (dto.value !== undefined) {
      data.value = this.normalizeValue(dto.value);
    }

    if (dto.sortOrder !== undefined) {
      data.sortOrder = dto.sortOrder;
    }

    try {
      const specification = await this.specificationRepository.update(
        existing.id,
        data,
      );

      return ApiResponse.updated(
        this.toResponse(specification),
        'Product specification updated successfully',
      );
    } catch (error) {
      this.specificationRepository.assertUniqueConstraint(error);
      throw error;
    }
  }

  async reorder(productId: string, dto: ReorderProductSpecificationsDto) {
    await this.requireProduct(productId);

    const ids = dto.items.map((item) => item.id);
    if (new Set(ids).size !== ids.length) {
      throw new BadRequestException(
        'Duplicate specification ids in sort payload',
      );
    }

    const specifications = await this.specificationRepository.reorder(
      productId,
      dto.items,
    );

    return ApiResponse.updated(
      specifications.map((specification) => this.toResponse(specification)),
      'Product specifications sorted successfully',
    );
  }

  async remove(productId: string, specificationId: string) {
    await this.requireProduct(productId);
    const existing = await this.requireSpecification(
      productId,
      specificationId,
    );

    await this.specificationRepository.delete(existing.id);

    return ApiResponse.deleted('Product specification deleted successfully');
  }

  private async requireProduct(productId: string): Promise<void> {
    const product = await this.productRepository.findById(productId);
    if (!product) {
      throw new NotFoundException('Product not found');
    }
  }

  private async requireSpecification(
    productId: string,
    specificationId: string,
  ): Promise<ProductSpecification> {
    const specification =
      await this.specificationRepository.findByIdForProduct(
        productId,
        specificationId,
      );
    if (!specification) {
      throw new NotFoundException('Product specification not found');
    }
    return specification;
  }

  private async ensureNameAvailable(
    productId: string,
    name: string,
    excludeId?: string,
  ): Promise<void> {
    if (
      await this.specificationRepository.nameExists(
        productId,
        name,
        excludeId,
      )
    ) {
      throw new ConflictException(
        `Specification "${name}" already exists for this product`,
      );
    }
  }

  private assertNoDuplicateNames(names: string[]): void {
    const normalized = names.map((name) => this.normalizeName(name));
    const seen = new Set<string>();

    for (const name of normalized) {
      const key = name.toLowerCase();
      if (seen.has(key)) {
        throw new BadRequestException(
          `Duplicate specification name in payload: ${name}`,
        );
      }
      seen.add(key);
    }
  }

  private normalizeName(name: string): string {
    const normalized = name.trim().replace(/\s+/g, ' ');
    if (!normalized) {
      throw new BadRequestException('Specification name cannot be empty');
    }
    return normalized;
  }

  private normalizeValue(value: string): string {
    const normalized = value.trim();
    if (!normalized) {
      throw new BadRequestException('Specification value cannot be empty');
    }
    return normalized;
  }

  private toResponse(
    specification: ProductSpecification,
  ): ProductSpecificationResponseDto {
    return {
      id: specification.id,
      productId: specification.productId,
      name: specification.name,
      value: specification.value,
      sortOrder: specification.sortOrder,
      createdAt: specification.createdAt,
      updatedAt: specification.updatedAt,
    };
  }
}
