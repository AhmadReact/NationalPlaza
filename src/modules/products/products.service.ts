import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  Prisma,
  ProductStatus,
  ProductVideoProvider,
} from '../../generated/prisma/client';
import { ApiResponse } from '../../common/response/api-response.helper';
import { slugify } from '../../common/utils/slug.util';
import { BrandRepository } from '../brands/repositories/brand.repository';
import { CategoryRepository } from '../categories/repositories/category.repository';
import { CreateProductDto } from './dto/create-product.dto';
import { ProductImageResponseDto } from './dto/product-image-response.dto';
import { ProductResponseDto } from './dto/product-response.dto';
import { ProductSpecificationResponseDto } from './dto/product-specification-response.dto';
import { QueryProductsDto } from './dto/query-products.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { ProductAttributesService } from './product-attributes.service';
import { parseProductVideoUrl, toProductVideo } from './product-video.util';
import { ProductAttributeValueRepository } from './repositories/product-attribute-value.repository';
import {
  ProductRepository,
  ProductWithRelations,
} from './repositories/product.repository';

@Injectable()
export class ProductsService {
  constructor(
    private readonly productRepository: ProductRepository,
    private readonly brandRepository: BrandRepository,
    private readonly categoryRepository: CategoryRepository,
    private readonly productAttributesService: ProductAttributesService,
    private readonly attributeValueRepository: ProductAttributeValueRepository,
  ) {}

  async create(dto: CreateProductDto) {
    const name = dto.name.trim();
    const sku = dto.sku.trim().toUpperCase();
    const slug = await this.resolveUniqueSlug(
      dto.slug?.trim() || slugify(name),
    );

    if (!slug) {
      throw new BadRequestException(
        'Unable to generate a valid slug from name',
      );
    }

    await this.ensureSkuAvailable(sku);
    const barcode = dto.barcode?.trim() || null;
    if (barcode) {
      await this.ensureBarcodeAvailable(barcode);
    }

    await this.requireBrand(dto.brandId);
    await this.requireCategory(dto.categoryId);
    this.assertSalePriceValid(dto.price, dto.salePrice);
    const video = this.resolveVideo(dto.videoUrl);

    const attributeRows = dto.attributeValues
      ? await this.productAttributesService.validateAndFlatten(
          dto.categoryId,
          dto.attributeValues,
        )
      : [];

    try {
      const created = await this.productRepository.createWithWarehouseStock({
        name,
        slug,
        sku,
        barcode,
        description: dto.description?.trim() || null,
        price: new Prisma.Decimal(dto.price),
        salePrice:
          dto.salePrice !== undefined
            ? new Prisma.Decimal(dto.salePrice)
            : null,
        costPrice:
          dto.costPrice !== undefined
            ? new Prisma.Decimal(dto.costPrice)
            : null,
        stock: dto.stock ?? 0,
        lowStock: dto.lowStock ?? 5,
        weightGrams: dto.weightGrams ?? null,
        ...video,
        isFeatured: dto.isFeatured ?? false,
        status: dto.status ?? ProductStatus.ACTIVE,
        brand: { connect: { id: dto.brandId } },
        category: { connect: { id: dto.categoryId } },
      });

      if (attributeRows.length > 0) {
        await this.attributeValueRepository.replaceAll(
          created.id,
          attributeRows,
        );
      }

      const product =
        (await this.productRepository.findById(created.id)) ?? created;

      return ApiResponse.created(
        this.toProductResponse(product),
        'Product created successfully',
      );
    } catch (error) {
      this.rethrowStockSyncError(error);
    }
  }

  async findAll(query: QueryProductsDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    this.assertPriceRange(query.minPrice, query.maxPrice);

    const { items, total } = await this.productRepository.findPaginated({
      page,
      limit,
      search: query.search?.trim(),
      status: query.status,
      brandIds: query.brandId,
      categoryId: query.categoryId,
      isFeatured: query.isFeatured,
      lowStockOnly: query.lowStockOnly,
      minPrice: query.minPrice,
      maxPrice: query.maxPrice,
      inStock: query.inStock,
      attrs: query.attrs,
    });

    return ApiResponse.paginated(
      items.map((product) => this.toProductResponse(product)),
      { page, limit, total },
      'Products fetched successfully',
    );
  }

  async findOne(id: string) {
    const product = await this.requireProduct(id);
    return ApiResponse.success(
      this.toProductResponse(product),
      'Product fetched successfully',
    );
  }

  async findBySlug(slug: string) {
    const product = await this.productRepository.findBySlug(slug);
    if (!product) {
      throw new NotFoundException('Product not found');
    }

    return ApiResponse.success(
      this.toProductResponse(product),
      'Product fetched successfully',
    );
  }

  async update(id: string, dto: UpdateProductDto) {
    const existing = await this.requireProduct(id);
    const data: Prisma.ProductUpdateInput = {};

    if (dto.name !== undefined) {
      data.name = dto.name.trim();
    }

    if (dto.slug !== undefined) {
      data.slug = await this.resolveUniqueSlug(dto.slug.trim(), id);
    }

    if (dto.sku !== undefined) {
      const sku = dto.sku.trim().toUpperCase();
      await this.ensureSkuAvailable(sku, id);
      data.sku = sku;
    }

    if (dto.barcode !== undefined) {
      if (dto.barcode === null || dto.barcode.trim() === '') {
        data.barcode = null;
      } else {
        const barcode = dto.barcode.trim();
        await this.ensureBarcodeAvailable(barcode, id);
        data.barcode = barcode;
      }
    }

    if (dto.description !== undefined) {
      data.description = dto.description?.trim() || null;
    }

    if (dto.brandId !== undefined) {
      await this.requireBrand(dto.brandId);
      data.brand = { connect: { id: dto.brandId } };
    }

    const nextCategoryId = dto.categoryId ?? existing.categoryId;
    const categoryChanged =
      dto.categoryId !== undefined && dto.categoryId !== existing.categoryId;

    if (dto.categoryId !== undefined) {
      await this.requireCategory(dto.categoryId);
      data.category = { connect: { id: dto.categoryId } };
    }

    const attributeRows =
      dto.attributeValues !== undefined
        ? await this.productAttributesService.validateAndFlatten(
            nextCategoryId,
            dto.attributeValues,
          )
        : null;

    const nextPrice =
      dto.price !== undefined ? dto.price : Number(existing.price);
    const nextSalePrice =
      dto.salePrice !== undefined
        ? dto.salePrice
        : existing.salePrice !== null
          ? Number(existing.salePrice)
          : undefined;

    if (dto.price !== undefined || dto.salePrice !== undefined) {
      this.assertSalePriceValid(
        nextPrice,
        nextSalePrice === null ? undefined : nextSalePrice,
      );
    }

    if (dto.price !== undefined) {
      data.price = new Prisma.Decimal(dto.price);
    }

    if (dto.salePrice !== undefined) {
      data.salePrice =
        dto.salePrice === null ? null : new Prisma.Decimal(dto.salePrice);
    }

    if (dto.costPrice !== undefined) {
      data.costPrice =
        dto.costPrice === null ? null : new Prisma.Decimal(dto.costPrice);
    }

    if (dto.lowStock !== undefined) {
      data.lowStock = dto.lowStock;
    }

    if (dto.weightGrams !== undefined) {
      data.weightGrams = dto.weightGrams;
    }

    if (dto.videoUrl !== undefined) {
      const video = this.resolveVideo(dto.videoUrl);
      data.videoUrl = video.videoUrl;
      data.videoProvider = video.videoProvider;
    }

    if (dto.isFeatured !== undefined) {
      data.isFeatured = dto.isFeatured;
    }

    if (dto.status !== undefined) {
      data.status = dto.status;
    }

    try {
      const updated =
        dto.stock !== undefined
          ? await this.productRepository.updateWithWarehouseStock(
              id,
              data,
              dto.stock,
            )
          : await this.productRepository.update(id, data);

      if (attributeRows) {
        await this.attributeValueRepository.replaceAll(id, attributeRows);
      } else if (categoryChanged) {
        await this.attributeValueRepository.deleteByProductId(id);
      }

      const product =
        (await this.productRepository.findById(id)) ?? updated;

      return ApiResponse.updated(
        this.toProductResponse(product),
        'Product updated successfully',
      );
    } catch (error) {
      this.rethrowStockSyncError(error);
    }
  }

  async remove(id: string) {
    await this.requireProduct(id);
    await this.productRepository.softDelete(id);

    return ApiResponse.deleted('Product deleted successfully');
  }

  async restore(id: string) {
    const product = await this.productRepository.findByIdIncludingDeleted(id);
    if (!product) {
      throw new NotFoundException('Product not found');
    }

    if (!product.deletedAt) {
      const active = await this.requireProduct(id);
      return ApiResponse.updated(
        this.toProductResponse(active),
        'Product is not deleted',
      );
    }

    const restoredSlug = await this.resolveUniqueSlug(
      slugify(product.name) || product.slug.replace(/-deleted-[a-f0-9]+$/i, ''),
      id,
    );

    const restoredSkuBase = product.sku
      .replace(/-deleted-[a-f0-9]+$/i, '')
      .toUpperCase();
    await this.ensureSkuAvailable(restoredSkuBase, id);

    let restoredBarcode: string | null = null;
    if (product.barcode) {
      restoredBarcode = product.barcode.replace(/-deleted-[a-f0-9]+$/i, '');
      await this.ensureBarcodeAvailable(restoredBarcode, id);
    }

    const restored = await this.productRepository.restore(id, {
      slug: restoredSlug,
      sku: restoredSkuBase,
      barcode: restoredBarcode,
    });

    return ApiResponse.updated(
      this.toProductResponse(restored),
      'Product restored successfully',
    );
  }

  private async requireProduct(id: string): Promise<ProductWithRelations> {
    const product = await this.productRepository.findById(id);
    if (!product) {
      throw new NotFoundException('Product not found');
    }
    return product;
  }

  private async requireBrand(brandId: string): Promise<void> {
    const brand = await this.brandRepository.findById(brandId);
    if (!brand) {
      throw new NotFoundException('Brand not found');
    }
  }

  private async requireCategory(categoryId: string): Promise<void> {
    const category = await this.categoryRepository.findById(categoryId);
    if (!category) {
      throw new NotFoundException('Category not found');
    }
  }

  private async ensureSkuAvailable(
    sku: string,
    excludeId?: string,
  ): Promise<void> {
    if (await this.productRepository.skuExists(sku, excludeId)) {
      throw new ConflictException('SKU already exists');
    }
  }

  private async ensureBarcodeAvailable(
    barcode: string,
    excludeId?: string,
  ): Promise<void> {
    if (await this.productRepository.barcodeExists(barcode, excludeId)) {
      throw new ConflictException('Barcode already exists');
    }
  }

  private resolveVideo(videoUrl: string | null | undefined): {
    videoUrl: string | null;
    videoProvider: ProductVideoProvider | null;
  } {
    if (videoUrl === undefined || videoUrl === null || videoUrl.trim() === '') {
      return { videoUrl: null, videoProvider: null };
    }

    const parsed = parseProductVideoUrl(videoUrl);
    if (!parsed) {
      throw new BadRequestException(
        'Enter a public YouTube, Facebook, or Instagram video link',
      );
    }

    return { videoUrl: parsed.url, videoProvider: parsed.provider };
  }

  private assertSalePriceValid(price: number, salePrice?: number): void {
    if (salePrice !== undefined && salePrice > price) {
      throw new BadRequestException('Sale price cannot be greater than price');
    }
  }

  private assertPriceRange(minPrice?: number, maxPrice?: number): void {
    if (
      minPrice !== undefined &&
      maxPrice !== undefined &&
      minPrice > maxPrice
    ) {
      throw new BadRequestException('minPrice cannot be greater than maxPrice');
    }
  }

  private rethrowStockSyncError(error: unknown): never {
    if (error instanceof Error && error.message === 'NO_DEFAULT_WAREHOUSE') {
      throw new BadRequestException(
        'Cannot set stock: no default warehouse is configured',
      );
    }
    if (
      error instanceof Error &&
      error.message === 'STOCK_BELOW_OTHER_WAREHOUSES'
    ) {
      throw new BadRequestException(
        'Stock cannot be lower than quantity held in non-default warehouses. Transfer stock first.',
      );
    }
    throw error;
  }

  private async resolveUniqueSlug(
    baseSlug: string,
    excludeId?: string,
  ): Promise<string> {
    const normalized = slugify(baseSlug);
    if (!normalized) {
      throw new BadRequestException('Slug cannot be empty');
    }

    let candidate = normalized;
    let suffix = 2;

    while (await this.productRepository.slugExists(candidate, excludeId)) {
      candidate = `${normalized}-${suffix}`;
      suffix += 1;

      if (suffix > 1000) {
        throw new ConflictException('Unable to generate a unique slug');
      }
    }

    return candidate;
  }

  private toDecimalNumber(
    value: Prisma.Decimal | number | null,
  ): number | null {
    if (value === null || value === undefined) {
      return null;
    }
    return Number(value);
  }

  private toProductResponse(product: ProductWithRelations): ProductResponseDto {
    const price = Number(product.price);
    const salePrice = this.toDecimalNumber(product.salePrice);
    const costPrice = this.toDecimalNumber(product.costPrice);
    const images = (product.images ?? []).map((image) =>
      this.toImageResponse(image),
    );
    const thumbnail =
      images.find((image) => image.isThumbnail) ?? images[0] ?? null;
    const specifications = (product.specifications ?? []).map((specification) =>
      this.toSpecificationResponse(specification),
    );
    const attributeValues = (product.attributeValues ?? []).map((value) =>
      this.productAttributesService.toResponse(value),
    );

    return {
      id: product.id,
      name: product.name,
      slug: product.slug,
      sku: product.sku,
      barcode: product.barcode,
      description: product.description,
      price,
      salePrice,
      costPrice,
      stock: product.stock,
      lowStock: product.lowStock,
      weightGrams: product.weightGrams,
      video: toProductVideo(product.videoProvider, product.videoUrl),
      isLowStock: product.stock <= product.lowStock,
      isFeatured: product.isFeatured,
      status: product.status,
      brandId: product.brandId,
      categoryId: product.categoryId,
      brand: product.brand,
      category: product.category,
      images,
      thumbnail,
      specifications,
      attributeValues,
      createdAt: product.createdAt,
      updatedAt: product.updatedAt,
    };
  }

  private toImageResponse(image: {
    id: string;
    productId: string;
    url: string;
    alt: string | null;
    sortOrder: number;
    isThumbnail: boolean;
    createdAt: Date;
    updatedAt: Date;
  }): ProductImageResponseDto {
    return {
      id: image.id,
      productId: image.productId,
      url: image.url,
      alt: image.alt,
      sortOrder: image.sortOrder,
      isThumbnail: image.isThumbnail,
      createdAt: image.createdAt,
      updatedAt: image.updatedAt,
    };
  }

  private toSpecificationResponse(specification: {
    id: string;
    productId: string;
    name: string;
    value: string;
    sortOrder: number;
    createdAt: Date;
    updatedAt: Date;
  }): ProductSpecificationResponseDto {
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
