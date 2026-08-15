import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ProductImage } from '../../generated/prisma/client';
import { ApiResponse } from '../../common/response/api-response.helper';
import { SupabaseStorageService } from '../../common/storage/supabase-storage.service';
import { ProductImageResponseDto } from './dto/product-image-response.dto';
import {
  ReorderProductImagesDto,
  UpdateProductImageDto,
} from './dto/update-product-image.dto';
import { ProductImageRepository } from './repositories/product-image.repository';
import { ProductRepository } from './repositories/product.repository';

const MAX_IMAGES_PER_PRODUCT = 12;

@Injectable()
export class ProductImagesService {
  constructor(
    private readonly productImageRepository: ProductImageRepository,
    private readonly productRepository: ProductRepository,
    private readonly supabaseStorage: SupabaseStorageService,
  ) {}

  async upload(productId: string, files: Express.Multer.File[]) {
    await this.requireProduct(productId);

    if (!files?.length) {
      throw new BadRequestException('At least one image file is required');
    }

    const currentCount =
      await this.productImageRepository.countByProductId(productId);
    if (currentCount + files.length > MAX_IMAGES_PER_PRODUCT) {
      throw new BadRequestException(
        `A product can have at most ${MAX_IMAGES_PER_PRODUCT} images`,
      );
    }

    const uploaded: { path: string; url: string }[] = [];
    const created: ProductImage[] = [];

    try {
      let nextSort =
        await this.productImageRepository.getNextSortOrder(productId);
      const hasThumbnail = Boolean(
        await this.productImageRepository.findThumbnail(productId),
      );

      for (const [index, file] of files.entries()) {
        const object = await this.supabaseStorage.uploadImage(
          file,
          `products/${productId}`,
        );
        uploaded.push(object);

        const image = await this.productImageRepository.create({
          url: object.url,
          path: object.path,
          sortOrder: nextSort,
          isThumbnail: !hasThumbnail && index === 0,
          product: { connect: { id: productId } },
        });
        created.push(image);
        nextSort += 1;
      }

      return ApiResponse.created(
        created.map((image) => this.toResponse(image)),
        created.length === 1
          ? 'Product image uploaded successfully'
          : 'Product images uploaded successfully',
      );
    } catch (error) {
      await this.supabaseStorage.deleteManyByPaths(
        uploaded.map((item) => item.path),
      );
      throw error;
    }
  }

  async findAll(productId: string) {
    await this.requireProduct(productId);
    const images =
      await this.productImageRepository.findByProductId(productId);

    return ApiResponse.success(
      images.map((image) => this.toResponse(image)),
      'Product images fetched successfully',
    );
  }

  async update(
    productId: string,
    imageId: string,
    dto: UpdateProductImageDto,
  ) {
    await this.requireProduct(productId);
    const existing = await this.requireImage(productId, imageId);

    const image = await this.productImageRepository.update(existing.id, {
      ...(dto.alt !== undefined
        ? { alt: dto.alt?.trim() || null }
        : {}),
      ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
    });

    return ApiResponse.updated(
      this.toResponse(image),
      'Product image updated successfully',
    );
  }

  async reorder(productId: string, dto: ReorderProductImagesDto) {
    await this.requireProduct(productId);

    const ids = dto.items.map((item) => item.id);
    if (new Set(ids).size !== ids.length) {
      throw new BadRequestException('Duplicate image ids in sort payload');
    }

    const images = await this.productImageRepository.reorder(
      productId,
      dto.items,
    );

    return ApiResponse.updated(
      images.map((image) => this.toResponse(image)),
      'Product images sorted successfully',
    );
  }

  async setThumbnail(productId: string, imageId: string) {
    await this.requireProduct(productId);
    await this.requireImage(productId, imageId);

    const image = await this.productImageRepository.setThumbnail(
      productId,
      imageId,
    );

    return ApiResponse.updated(
      this.toResponse(image),
      'Product thumbnail updated successfully',
    );
  }

  async remove(productId: string, imageId: string) {
    await this.requireProduct(productId);
    const existing = await this.requireImage(productId, imageId);

    await this.productImageRepository.delete(existing.id);
    await this.supabaseStorage.deleteByPath(existing.path);

    if (existing.isThumbnail) {
      await this.productImageRepository.promoteNextThumbnail(productId);
    }

    return ApiResponse.deleted('Product image deleted successfully');
  }

  private async requireProduct(productId: string): Promise<void> {
    const product = await this.productRepository.findById(productId);
    if (!product) {
      throw new NotFoundException('Product not found');
    }
  }

  private async requireImage(
    productId: string,
    imageId: string,
  ): Promise<ProductImage> {
    const image = await this.productImageRepository.findByIdForProduct(
      productId,
      imageId,
    );
    if (!image) {
      throw new NotFoundException('Product image not found');
    }
    return image;
  }

  private toResponse(image: ProductImage): ProductImageResponseDto {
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
}
