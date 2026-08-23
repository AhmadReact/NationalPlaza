import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  BannerLinkType,
  BannerPlacement,
  Prisma,
  ProductStatus,
} from '../../generated/prisma/client';
import { ApiResponse } from '../../common/response/api-response.helper';
import { SupabaseStorageService } from '../../common/storage/supabase-storage.service';
import {
  BannerLinkTargetDto,
  BannerResponseDto,
  CreateBannerDto,
  QueryAdminBannersDto,
  QueryBannersDto,
  ReorderBannersDto,
  UpdateBannerDto,
} from './dto/banner.dto';
import {
  BannerCategoryRef,
  BannerProductRef,
  BannerRepository,
  BannerWithRelations,
} from './repositories/banner.repository';

type NormalizedLink = {
  productId: string | null;
  categoryId: string | null;
  url: string | null;
};

@Injectable()
export class BannersService {
  constructor(
    private readonly bannerRepository: BannerRepository,
    private readonly supabaseStorage: SupabaseStorageService,
  ) {}

  async listPublic(query: QueryBannersDto) {
    this.assertPlacementFilters(query.placement, query.categoryId, query.productId);

    const banners = await this.bannerRepository.findPublic({
      placement: query.placement,
      categoryId:
        query.placement === BannerPlacement.CATEGORY
          ? query.categoryId
          : undefined,
      productId:
        query.placement === BannerPlacement.PRODUCT
          ? query.productId
          : undefined,
      now: new Date(),
    });

    return ApiResponse.success(
      banners
        .filter((banner) => Boolean(banner.imageUrl))
        .map((banner) => this.toResponse(banner, true)),
      'Banners fetched successfully',
    );
  }

  async listAdmin(query: QueryAdminBannersDto) {
    const banners = await this.bannerRepository.findAdmin({
      placement: query.placement,
      isActive: query.isActive,
    });

    return ApiResponse.success(
      banners.map((banner) => this.toResponse(banner, false)),
      'Banners fetched successfully',
    );
  }

  async findOne(id: string) {
    const banner = await this.requireBanner(id);
    return ApiResponse.success(
      this.toResponse(banner, false),
      'Banner fetched successfully',
    );
  }

  async create(dto: CreateBannerDto) {
    const link = await this.normalizeLinkFields({
      placement: dto.placement,
      linkType: dto.linkType ?? BannerLinkType.NONE,
      productId: dto.productId ?? null,
      categoryId: dto.categoryId ?? null,
      url: dto.url ?? null,
    });

    const startsAt = this.parseDate(dto.startsAt);
    const endsAt = this.parseDate(dto.endsAt);
    this.assertSchedule(startsAt, endsAt);

    const banner = await this.bannerRepository.create({
      title: dto.title.trim(),
      subtitle: this.emptyToNull(dto.subtitle),
      alt: this.emptyToNull(dto.alt),
      placement: dto.placement,
      linkType: dto.linkType ?? BannerLinkType.NONE,
      url: link.url,
      isActive: dto.isActive ?? true,
      sortOrder: dto.sortOrder ?? 0,
      startsAt,
      endsAt,
      ...(link.productId
        ? { product: { connect: { id: link.productId } } }
        : {}),
      ...(link.categoryId
        ? { category: { connect: { id: link.categoryId } } }
        : {}),
    });

    return ApiResponse.created(
      this.toResponse(banner, false),
      'Banner created successfully',
    );
  }

  async update(id: string, dto: UpdateBannerDto) {
    const existing = await this.requireBanner(id);

    const placement = dto.placement ?? existing.placement;
    const linkType = dto.linkType ?? existing.linkType;
    const link = await this.normalizeLinkFields({
      placement,
      linkType,
      productId:
        dto.productId !== undefined ? dto.productId : existing.productId,
      categoryId:
        dto.categoryId !== undefined ? dto.categoryId : existing.categoryId,
      url: dto.url !== undefined ? dto.url : existing.url,
    });

    const startsAt =
      dto.startsAt !== undefined
        ? this.parseDate(dto.startsAt)
        : existing.startsAt;
    const endsAt =
      dto.endsAt !== undefined ? this.parseDate(dto.endsAt) : existing.endsAt;
    this.assertSchedule(startsAt, endsAt);

    const data: Prisma.BannerUpdateInput = {
      placement,
      linkType,
      url: link.url,
      product:
        link.productId === null
          ? { disconnect: true }
          : { connect: { id: link.productId } },
      category:
        link.categoryId === null
          ? { disconnect: true }
          : { connect: { id: link.categoryId } },
      startsAt,
      endsAt,
    };

    if (dto.title !== undefined) data.title = dto.title.trim();
    if (dto.subtitle !== undefined) {
      data.subtitle = this.emptyToNull(dto.subtitle);
    }
    if (dto.alt !== undefined) data.alt = this.emptyToNull(dto.alt);
    if (dto.isActive !== undefined) data.isActive = dto.isActive;
    if (dto.sortOrder !== undefined) data.sortOrder = dto.sortOrder;

    const banner = await this.bannerRepository.update(id, data);
    return ApiResponse.updated(
      this.toResponse(banner, false),
      'Banner updated successfully',
    );
  }

  async reorder(dto: ReorderBannersDto) {
    const ids = dto.items.map((item) => item.id);
    if (new Set(ids).size !== ids.length) {
      throw new BadRequestException('Duplicate banner ids in sort payload');
    }

    const existing = await this.bannerRepository.findMany({
      where: { id: { in: ids } },
    });
    if (existing.length !== ids.length) {
      throw new NotFoundException('One or more banners were not found');
    }

    const banners = await this.bannerRepository.reorder(dto.items);
    return ApiResponse.updated(
      banners.map((banner) => this.toResponse(banner, false)),
      'Banners reordered successfully',
    );
  }

  async uploadImage(
    id: string,
    file: Express.Multer.File | undefined,
    variant: 'desktop' | 'mobile',
  ) {
    const existing = await this.requireBanner(id);
    if (!file) {
      throw new BadRequestException('Image file is required');
    }

    const uploaded = await this.supabaseStorage.uploadImage(
      file,
      `banners/${id}`,
    );

    const previousPath =
      variant === 'desktop' ? existing.imagePath : existing.mobileImagePath;

    try {
      const banner = await this.bannerRepository.update(id, {
        ...(variant === 'desktop'
          ? { imageUrl: uploaded.url, imagePath: uploaded.path }
          : {
              mobileImageUrl: uploaded.url,
              mobileImagePath: uploaded.path,
            }),
      });

      if (previousPath && previousPath !== uploaded.path) {
        await this.supabaseStorage.deleteByPath(previousPath);
      }

      return ApiResponse.updated(
        this.toResponse(banner, false),
        variant === 'desktop'
          ? 'Banner image uploaded successfully'
          : 'Banner mobile image uploaded successfully',
      );
    } catch (error) {
      await this.supabaseStorage.deleteByPath(uploaded.path);
      throw error;
    }
  }

  async removeMobileImage(id: string) {
    const existing = await this.requireBanner(id);
    if (!existing.mobileImagePath && !existing.mobileImageUrl) {
      throw new NotFoundException('Banner does not have a mobile image');
    }

    const banner = await this.bannerRepository.update(id, {
      mobileImageUrl: null,
      mobileImagePath: null,
    });
    await this.supabaseStorage.deleteByPath(existing.mobileImagePath);

    return ApiResponse.updated(
      this.toResponse(banner, false),
      'Banner mobile image removed successfully',
    );
  }

  async remove(id: string) {
    const existing = await this.requireBanner(id);
    await this.bannerRepository.delete(id);
    await this.supabaseStorage.deleteManyByPaths(
      [existing.imagePath, existing.mobileImagePath].filter(
        (path): path is string => Boolean(path),
      ),
    );

    return ApiResponse.deleted('Banner deleted successfully');
  }

  private assertPlacementFilters(
    placement: BannerPlacement,
    categoryId?: string,
    productId?: string,
  ): void {
    if (placement === BannerPlacement.CATEGORY && !categoryId) {
      throw new BadRequestException(
        'categoryId is required when placement is CATEGORY',
      );
    }
    if (placement === BannerPlacement.PRODUCT && !productId) {
      throw new BadRequestException(
        'productId is required when placement is PRODUCT',
      );
    }
  }

  private async normalizeLinkFields(input: {
    placement: BannerPlacement;
    linkType: BannerLinkType;
    productId: string | null;
    categoryId: string | null;
    url: string | null;
  }): Promise<NormalizedLink> {
    const needsDisplayCategory = input.placement === BannerPlacement.CATEGORY;
    const needsDisplayProduct = input.placement === BannerPlacement.PRODUCT;

    let productId = input.productId;
    let categoryId = input.categoryId;
    let url = this.emptyToNull(input.url);

    if (needsDisplayCategory && !categoryId) {
      throw new BadRequestException(
        'categoryId is required when placement is CATEGORY',
      );
    }
    if (needsDisplayProduct && !productId) {
      throw new BadRequestException(
        'productId is required when placement is PRODUCT',
      );
    }

    switch (input.linkType) {
      case BannerLinkType.PRODUCT:
        if (!productId) {
          throw new BadRequestException(
            'productId is required when linkType is PRODUCT',
          );
        }
        url = null;
        if (!needsDisplayCategory) categoryId = null;
        break;
      case BannerLinkType.CATEGORY:
        if (!categoryId) {
          throw new BadRequestException(
            'categoryId is required when linkType is CATEGORY',
          );
        }
        url = null;
        if (!needsDisplayProduct) productId = null;
        break;
      case BannerLinkType.URL:
        if (!url) {
          throw new BadRequestException('url is required when linkType is URL');
        }
        this.assertBannerUrl(url);
        if (!needsDisplayProduct) productId = null;
        if (!needsDisplayCategory) categoryId = null;
        break;
      case BannerLinkType.NONE:
        url = null;
        if (!needsDisplayProduct) productId = null;
        if (!needsDisplayCategory) categoryId = null;
        break;
      default:
        throw new BadRequestException('Invalid linkType');
    }

    if (productId) {
      await this.requireProduct(productId);
    }
    if (categoryId) {
      await this.requireCategory(categoryId);
    }

    return { productId, categoryId, url };
  }

  private assertBannerUrl(url: string): void {
    if (url.startsWith('/') && url.length > 1 && !url.startsWith('//')) {
      return;
    }

    try {
      const parsed = new URL(url);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return;
      }
    } catch {
      // handled below
    }

    throw new BadRequestException(
      'url must be an absolute http(s) URL or a site-relative path starting with /',
    );
  }

  private assertSchedule(startsAt: Date | null, endsAt: Date | null): void {
    if (startsAt && endsAt && startsAt > endsAt) {
      throw new BadRequestException('startsAt must be before or equal to endsAt');
    }
  }

  private parseDate(value?: string | null): Date | null {
    if (value === undefined || value === null || value === '') {
      return null;
    }
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) {
      throw new BadRequestException('Invalid date');
    }
    return parsed;
  }

  private emptyToNull(value?: string | null): string | null {
    if (value === undefined || value === null) {
      return null;
    }
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }

  private async requireBanner(id: string): Promise<BannerWithRelations> {
    const banner = await this.bannerRepository.findById(id);
    if (!banner) {
      throw new NotFoundException('Banner not found');
    }
    return banner;
  }

  private async requireProduct(id: string): Promise<void> {
    const product = await this.bannerRepository.findProductRef(id);
    if (!product) {
      throw new NotFoundException('Product not found');
    }
  }

  private async requireCategory(id: string): Promise<void> {
    const category = await this.bannerRepository.findCategoryRef(id);
    if (!category) {
      throw new NotFoundException('Category not found');
    }
  }

  private toProductSummary(
    product: BannerProductRef | null,
    storefront: boolean,
  ): BannerLinkTargetDto | null {
    if (!product || product.deletedAt) {
      return null;
    }
    if (storefront && product.status !== ProductStatus.ACTIVE) {
      return null;
    }
    return { id: product.id, name: product.name, slug: product.slug };
  }

  private toCategorySummary(
    category: BannerCategoryRef | null,
    storefront: boolean,
  ): BannerLinkTargetDto | null {
    if (!category || category.deletedAt) {
      return null;
    }
    if (storefront && !category.isActive) {
      return null;
    }
    return { id: category.id, name: category.name, slug: category.slug };
  }

  private toResponse(
    banner: BannerWithRelations,
    storefront: boolean,
  ): BannerResponseDto {
    const product = this.toProductSummary(banner.product, storefront);
    const category = this.toCategorySummary(banner.category, storefront);

    let href: string | null = null;
    switch (banner.linkType) {
      case BannerLinkType.PRODUCT:
        href = product ? `/products/${product.slug}` : null;
        break;
      case BannerLinkType.CATEGORY:
        href = category ? `/categories/${category.slug}` : null;
        break;
      case BannerLinkType.URL:
        href = banner.url;
        break;
      default:
        href = null;
    }

    return {
      id: banner.id,
      title: banner.title,
      subtitle: banner.subtitle,
      alt: banner.alt,
      placement: banner.placement,
      linkType: banner.linkType,
      imageUrl: banner.imageUrl,
      mobileImageUrl: banner.mobileImageUrl,
      productId: banner.productId,
      categoryId: banner.categoryId,
      url: banner.url,
      href,
      product,
      category,
      isActive: banner.isActive,
      sortOrder: banner.sortOrder,
      startsAt: banner.startsAt,
      endsAt: banner.endsAt,
      createdAt: banner.createdAt,
      updatedAt: banner.updatedAt,
    };
  }
}
