import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  HomeSectionType,
  Prisma,
} from '../../generated/prisma/client';
import { ApiResponse } from '../../common/response/api-response.helper';
import { collectCategoryAndDescendantIds } from './home-category.util';
import {
  CreateHomeSectionDto,
  HomePageResponseDto,
  HomeProductCardDto,
  HomeSectionResponseDto,
  HomeStorefrontSectionDto,
  QueryAdminHomeSectionsDto,
  ReorderHomeSectionsDto,
  UpdateHomeSectionDto,
} from './dto/home.dto';
import {
  HomeProductRecord,
  HomeReviewSummary,
  HomeSectionCategoryRef,
  HomeSectionRepository,
  HomeSectionWithRelations,
} from './repositories/home-section.repository';

@Injectable()
export class HomeService {
  constructor(private readonly homeSectionRepository: HomeSectionRepository) {}

  async getStorefront() {
    const [categories, sections, hierarchy] = await Promise.all([
      this.homeSectionRepository.findHomeCategories(),
      this.homeSectionRepository.findPublic(),
      this.homeSectionRepository.findActiveCategoryParents(),
    ]);

    const liveSections = sections.filter((section) =>
      this.isStorefrontSectionVisible(section),
    );

    const sectionProducts = await Promise.all(
      liveSections.map((section) =>
        this.homeSectionRepository.findHomeProducts({
          limit: section.productLimit,
          ...(section.type === HomeSectionType.FEATURED_PRODUCTS
            ? { featuredOnly: true }
            : {
                categoryIds: collectCategoryAndDescendantIds(
                  section.categoryId!,
                  hierarchy,
                ),
              }),
        }),
      ),
    );

    const productIds = [
      ...new Set(sectionProducts.flatMap((products) => products.map((p) => p.id))),
    ];
    const reviews =
      await this.homeSectionRepository.findReviewSummaries(productIds);

    const data: HomePageResponseDto = {
      categories: categories.map((category) => ({
        id: category.id,
        name: category.name,
        slug: category.slug,
        image: category.image,
        href: `/categories/${category.slug}`,
      })),
      sections: liveSections
        .map((section, index) =>
          this.toStorefrontSection(
            section,
            sectionProducts[index] ?? [],
            reviews,
          ),
        )
        .filter((section) => section.products.length > 0),
    };

    return ApiResponse.success(data, 'Home page fetched successfully');
  }

  async listAdmin(query: QueryAdminHomeSectionsDto) {
    const sections = await this.homeSectionRepository.findAdmin({
      type: query.type,
      isActive: query.isActive,
    });

    return ApiResponse.success(
      sections.map((section) => this.toAdminResponse(section)),
      'Home sections fetched successfully',
    );
  }

  async findOne(id: string) {
    const section = await this.requireSection(id);
    return ApiResponse.success(
      this.toAdminResponse(section),
      'Home section fetched successfully',
    );
  }

  async create(dto: CreateHomeSectionDto) {
    const fields = await this.normalizeFields({
      type: dto.type,
      categoryId: dto.categoryId ?? null,
      title: dto.title,
    });

    const section = await this.homeSectionRepository.create({
      title: fields.title,
      type: fields.type,
      productLimit: dto.productLimit ?? 4,
      isActive: dto.isActive ?? true,
      sortOrder: dto.sortOrder ?? 0,
      ...(fields.categoryId
        ? { category: { connect: { id: fields.categoryId } } }
        : {}),
    });

    return ApiResponse.created(
      this.toAdminResponse(section),
      'Home section created successfully',
    );
  }

  async update(id: string, dto: UpdateHomeSectionDto) {
    const existing = await this.requireSection(id);
    const fields = await this.normalizeFields({
      type: dto.type ?? existing.type,
      categoryId:
        dto.categoryId !== undefined ? dto.categoryId : existing.categoryId,
      title: dto.title !== undefined ? dto.title : existing.title,
    });

    const data: Prisma.HomeSectionUpdateInput = {
      title: fields.title,
      type: fields.type,
      category:
        fields.categoryId === null
          ? { disconnect: true }
          : { connect: { id: fields.categoryId } },
    };

    if (dto.productLimit !== undefined) data.productLimit = dto.productLimit;
    if (dto.isActive !== undefined) data.isActive = dto.isActive;
    if (dto.sortOrder !== undefined) data.sortOrder = dto.sortOrder;

    const section = await this.homeSectionRepository.update(id, data);
    return ApiResponse.updated(
      this.toAdminResponse(section),
      'Home section updated successfully',
    );
  }

  async reorder(dto: ReorderHomeSectionsDto) {
    const ids = dto.items.map((item) => item.id);
    if (new Set(ids).size !== ids.length) {
      throw new BadRequestException('Duplicate home section ids in sort payload');
    }

    const existing = await this.homeSectionRepository.findMany({
      where: { id: { in: ids } },
    });
    if (existing.length !== ids.length) {
      throw new NotFoundException('One or more home sections were not found');
    }

    const sections = await this.homeSectionRepository.reorder(dto.items);
    return ApiResponse.updated(
      sections.map((section) => this.toAdminResponse(section)),
      'Home sections reordered successfully',
    );
  }

  async remove(id: string) {
    await this.requireSection(id);
    await this.homeSectionRepository.delete(id);
    return ApiResponse.deleted('Home section deleted successfully');
  }

  private async normalizeFields(input: {
    type: HomeSectionType;
    categoryId: string | null;
    title?: string | null;
  }): Promise<{
    type: HomeSectionType;
    categoryId: string | null;
    title: string | null;
  }> {
    let categoryId = input.categoryId;

    if (input.type === HomeSectionType.CATEGORY_PRODUCTS) {
      if (!categoryId) {
        throw new BadRequestException(
          'categoryId is required when type is CATEGORY_PRODUCTS',
        );
      }
      await this.requireCategory(categoryId);
    } else {
      categoryId = null;
    }

    return {
      type: input.type,
      categoryId,
      title: this.emptyToNull(input.title),
    };
  }

  private async requireSection(id: string): Promise<HomeSectionWithRelations> {
    const section = await this.homeSectionRepository.findById(id);
    if (!section) {
      throw new NotFoundException('Home section not found');
    }
    return section;
  }

  private async requireCategory(id: string): Promise<void> {
    const category = await this.homeSectionRepository.findCategoryRef(id);
    if (!category) {
      throw new NotFoundException('Category not found');
    }
  }

  private isStorefrontSectionVisible(section: HomeSectionWithRelations): boolean {
    if (section.type !== HomeSectionType.CATEGORY_PRODUCTS) {
      return true;
    }

    const category = section.category;
    return Boolean(
      section.categoryId &&
        category &&
        !category.deletedAt &&
        category.isActive,
    );
  }

  private toStorefrontSection(
    section: HomeSectionWithRelations,
    products: HomeProductRecord[],
    reviews: Map<string, HomeReviewSummary>,
  ): HomeStorefrontSectionDto {
    const category = this.toCategorySummary(section.category);
    const title =
      section.title?.trim() ||
      category?.name ||
      (section.type === HomeSectionType.FEATURED_PRODUCTS ? 'Featured' : 'Products');

    return {
      id: section.id,
      title,
      type: section.type,
      href:
        section.type === HomeSectionType.CATEGORY_PRODUCTS && category
          ? `/categories/${category.slug}`
          : '/products?isFeatured=true',
      products: products.map((product) =>
        this.toProductCard(product, reviews.get(product.id)),
      ),
    };
  }

  private toProductCard(
    product: HomeProductRecord,
    review?: HomeReviewSummary,
  ): HomeProductCardDto {
    const price = Number(product.price);
    const salePrice =
      product.salePrice === null ? null : Number(product.salePrice);
    const thumbnail = product.images[0] ?? null;

    return {
      id: product.id,
      name: product.name,
      slug: product.slug,
      brand: product.brand,
      category: product.category,
      price,
      salePrice,
      onSale: salePrice !== null && salePrice < price,
      thumbnailUrl: thumbnail?.url ?? null,
      thumbnailAlt: thumbnail?.alt ?? null,
      averageRating: review?.averageRating ?? 0,
      reviewCount: review?.reviewCount ?? 0,
      stock: product.stock,
      href: `/products/${product.slug}`,
    };
  }

  private toAdminResponse(section: HomeSectionWithRelations): HomeSectionResponseDto {
    return {
      id: section.id,
      title: section.title,
      type: section.type,
      categoryId: section.categoryId,
      category: this.toCategorySummary(section.category),
      productLimit: section.productLimit,
      isActive: section.isActive,
      sortOrder: section.sortOrder,
      createdAt: section.createdAt,
      updatedAt: section.updatedAt,
    };
  }

  private toCategorySummary(
    category: HomeSectionCategoryRef | null,
  ): { id: string; name: string; slug: string; isActive: boolean } | null {
    if (!category || category.deletedAt) {
      return null;
    }
    return {
      id: category.id,
      name: category.name,
      slug: category.slug,
      isActive: category.isActive,
    };
  }

  private emptyToNull(value?: string | null): string | null {
    if (value === undefined || value === null) {
      return null;
    }
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
}
