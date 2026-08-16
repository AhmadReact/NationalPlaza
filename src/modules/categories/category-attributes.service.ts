import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AttributeInputType,
  CategoryAttributeOption,
  Prisma,
  ProductStatus,
} from '../../generated/prisma/client';
import { ApiResponse } from '../../common/response/api-response.helper';
import { slugify } from '../../common/utils/slug.util';
import {
  CategoryAttributeOptionResponseDto,
  CategoryAttributeResponseDto,
} from './dto/category-attribute-response.dto';
import {
  CategoryFilterGroupDto,
  CategoryFiltersResponseDto,
} from './dto/category-filters-response.dto';
import {
  CreateCategoryAttributeDto,
  CreateCategoryAttributeOptionDto,
  ReorderCategoryAttributeOptionsDto,
  ReorderCategoryAttributesDto,
  UpdateCategoryAttributeDto,
  UpdateCategoryAttributeOptionDto,
} from './dto/category-attribute.dto';
import { QueryCategoryFiltersDto } from './dto/query-category-filters.dto';
import {
  CategoryAttributeRepository,
  CategoryAttributeWithOptions,
} from './repositories/category-attribute.repository';
import { CategoryRepository } from './repositories/category.repository';

const MAX_ATTRIBUTES_PER_CATEGORY = 20;
const MAX_OPTIONS_PER_ATTRIBUTE = 50;

@Injectable()
export class CategoryAttributesService {
  constructor(
    private readonly categoryRepository: CategoryRepository,
    private readonly attributeRepository: CategoryAttributeRepository,
  ) {}

  async create(categoryId: string, dto: CreateCategoryAttributeDto) {
    await this.requireCategory(categoryId);

    const existing = await this.attributeRepository.findByCategoryId(categoryId);
    const incomingOptions = dto.options ?? [];
    if (existing.length >= MAX_ATTRIBUTES_PER_CATEGORY) {
      throw new BadRequestException(
        `A category can have at most ${MAX_ATTRIBUTES_PER_CATEGORY} filter attributes`,
      );
    }
    if (incomingOptions.length > MAX_OPTIONS_PER_ATTRIBUTE) {
      throw new BadRequestException(
        `An attribute can have at most ${MAX_OPTIONS_PER_ATTRIBUTE} options`,
      );
    }

    const name = this.normalizeLabel(dto.name, 'Attribute name');
    const slug = await this.resolveUniqueSlug(
      categoryId,
      dto.slug?.trim() || slugify(name),
    );
    this.assertNoDuplicateOptionValues(incomingOptions);

    const sortOrder =
      dto.sortOrder ??
      (await this.attributeRepository.getNextSortOrder(categoryId));

    try {
      const attribute = await this.attributeRepository.create({
        name,
        slug,
        inputType: dto.inputType ?? AttributeInputType.SELECT,
        isFilterable: dto.isFilterable ?? true,
        isRequired: dto.isRequired ?? false,
        sortOrder,
        category: { connect: { id: categoryId } },
        options: incomingOptions.length
          ? {
              create: incomingOptions.map((option, index) => ({
                label: this.normalizeLabel(option.label, 'Option label'),
                value: this.resolveOptionValue(option.label, option.value),
                sortOrder: option.sortOrder ?? index,
              })),
            }
          : undefined,
      });

      return ApiResponse.created(
        this.toAttributeResponse(attribute),
        'Category attribute created successfully',
      );
    } catch (error) {
      this.attributeRepository.assertUniqueConstraint(
        error,
        'An attribute with this slug already exists for the category',
      );
      throw error;
    }
  }

  async findAll(categoryId: string) {
    await this.requireCategory(categoryId);
    const attributes =
      await this.attributeRepository.findByCategoryId(categoryId);

    return ApiResponse.success(
      attributes.map((attribute) => this.toAttributeResponse(attribute)),
      'Category attributes fetched successfully',
    );
  }

  async update(
    categoryId: string,
    attributeId: string,
    dto: UpdateCategoryAttributeDto,
  ) {
    await this.requireCategory(categoryId);
    const existing = await this.requireAttribute(categoryId, attributeId);

    if (
      dto.name === undefined &&
      dto.slug === undefined &&
      dto.inputType === undefined &&
      dto.isFilterable === undefined &&
      dto.isRequired === undefined &&
      dto.sortOrder === undefined
    ) {
      throw new BadRequestException('No fields provided to update');
    }

    const data: Prisma.CategoryAttributeUpdateInput = {};

    if (dto.name !== undefined) {
      data.name = this.normalizeLabel(dto.name, 'Attribute name');
    }

    if (dto.slug !== undefined) {
      data.slug = await this.resolveUniqueSlug(
        categoryId,
        dto.slug.trim(),
        existing.id,
      );
    }

    if (dto.inputType !== undefined) {
      if (
        dto.inputType !== AttributeInputType.MULTI_SELECT &&
        existing.inputType === AttributeInputType.MULTI_SELECT
      ) {
        await this.assertSingleValuePerProduct(existing.id);
      }
      data.inputType = dto.inputType;
    }

    if (dto.isFilterable !== undefined) {
      data.isFilterable = dto.isFilterable;
    }

    if (dto.isRequired !== undefined) {
      data.isRequired = dto.isRequired;
    }

    if (dto.sortOrder !== undefined) {
      data.sortOrder = dto.sortOrder;
    }

    try {
      const attribute = await this.attributeRepository.update(existing.id, data);
      return ApiResponse.updated(
        this.toAttributeResponse(attribute),
        'Category attribute updated successfully',
      );
    } catch (error) {
      this.attributeRepository.assertUniqueConstraint(
        error,
        'An attribute with this slug already exists for the category',
      );
      throw error;
    }
  }

  async reorder(categoryId: string, dto: ReorderCategoryAttributesDto) {
    await this.requireCategory(categoryId);
    const ids = dto.items.map((item) => item.id);
    if (new Set(ids).size !== ids.length) {
      throw new BadRequestException('Duplicate attribute ids in sort payload');
    }

    const attributes = await this.attributeRepository.reorder(
      categoryId,
      dto.items,
    );

    return ApiResponse.updated(
      attributes.map((attribute) => this.toAttributeResponse(attribute)),
      'Category attributes sorted successfully',
    );
  }

  async remove(categoryId: string, attributeId: string) {
    await this.requireCategory(categoryId);
    const existing = await this.requireAttribute(categoryId, attributeId);
    await this.attributeRepository.delete(existing.id);

    return ApiResponse.deleted('Category attribute deleted successfully');
  }

  async addOption(
    categoryId: string,
    attributeId: string,
    dto: CreateCategoryAttributeOptionDto,
  ) {
    await this.requireCategory(categoryId);
    const attribute = await this.requireAttribute(categoryId, attributeId);

    if (attribute.options.length >= MAX_OPTIONS_PER_ATTRIBUTE) {
      throw new BadRequestException(
        `An attribute can have at most ${MAX_OPTIONS_PER_ATTRIBUTE} options`,
      );
    }

    const label = this.normalizeLabel(dto.label, 'Option label');
    const value = this.resolveOptionValue(label, dto.value);
    await this.ensureOptionValueAvailable(attribute.id, value);

    const sortOrder =
      dto.sortOrder ??
      (await this.attributeRepository.getNextOptionSortOrder(attribute.id));

    try {
      const option = await this.attributeRepository.createOption({
        label,
        value,
        sortOrder,
        attribute: { connect: { id: attribute.id } },
      });

      return ApiResponse.created(
        this.toOptionResponse(option),
        'Attribute option created successfully',
      );
    } catch (error) {
      this.attributeRepository.assertUniqueConstraint(
        error,
        'An option with this value already exists for the attribute',
      );
      throw error;
    }
  }

  async updateOption(
    categoryId: string,
    attributeId: string,
    optionId: string,
    dto: UpdateCategoryAttributeOptionDto,
  ) {
    await this.requireCategory(categoryId);
    await this.requireAttribute(categoryId, attributeId);
    const existing = await this.requireOption(attributeId, optionId);

    if (
      dto.label === undefined &&
      dto.value === undefined &&
      dto.sortOrder === undefined
    ) {
      throw new BadRequestException('No fields provided to update');
    }

    const data: Prisma.CategoryAttributeOptionUpdateInput = {};

    if (dto.label !== undefined) {
      data.label = this.normalizeLabel(dto.label, 'Option label');
    }

    if (dto.value !== undefined) {
      const value = this.resolveOptionValue(
        dto.label ?? existing.label,
        dto.value,
      );
      await this.ensureOptionValueAvailable(attributeId, value, existing.id);
      data.value = value;
    }

    if (dto.sortOrder !== undefined) {
      data.sortOrder = dto.sortOrder;
    }

    try {
      const option = await this.attributeRepository.updateOption(
        existing.id,
        data,
      );
      return ApiResponse.updated(
        this.toOptionResponse(option),
        'Attribute option updated successfully',
      );
    } catch (error) {
      this.attributeRepository.assertUniqueConstraint(
        error,
        'An option with this value already exists for the attribute',
      );
      throw error;
    }
  }

  async reorderOptions(
    categoryId: string,
    attributeId: string,
    dto: ReorderCategoryAttributeOptionsDto,
  ) {
    await this.requireCategory(categoryId);
    await this.requireAttribute(categoryId, attributeId);

    const ids = dto.items.map((item) => item.id);
    if (new Set(ids).size !== ids.length) {
      throw new BadRequestException('Duplicate option ids in sort payload');
    }

    const options = await this.attributeRepository.reorderOptions(
      attributeId,
      dto.items,
    );

    return ApiResponse.updated(
      options.map((option) => this.toOptionResponse(option)),
      'Attribute options sorted successfully',
    );
  }

  async removeOption(
    categoryId: string,
    attributeId: string,
    optionId: string,
  ) {
    await this.requireCategory(categoryId);
    await this.requireAttribute(categoryId, attributeId);
    const existing = await this.requireOption(attributeId, optionId);
    await this.attributeRepository.deleteOption(existing.id);

    return ApiResponse.deleted('Attribute option deleted successfully');
  }

  async getFilters(
    categoryId: string,
    query: QueryCategoryFiltersDto,
  ): Promise<ReturnType<typeof ApiResponse.success<CategoryFiltersResponseDto>>> {
    const category = await this.requireCategory(categoryId);
    return this.buildFilters(category, query);
  }

  async getFiltersBySlug(
    slug: string,
    query: QueryCategoryFiltersDto,
  ): Promise<ReturnType<typeof ApiResponse.success<CategoryFiltersResponseDto>>> {
    const category = await this.categoryRepository.findBySlug(slug);
    if (!category) {
      throw new NotFoundException('Category not found');
    }
    return this.buildFilters(category, query);
  }

  private async buildFilters(
    category: { id: string; name: string; slug: string },
    query: QueryCategoryFiltersDto,
  ) {
    if (
      query.minPrice !== undefined &&
      query.maxPrice !== undefined &&
      query.minPrice > query.maxPrice
    ) {
      throw new BadRequestException('minPrice cannot be greater than maxPrice');
    }

    const filterParams = {
      categoryId: category.id,
      status: query.status ?? ProductStatus.ACTIVE,
      brandIds: query.brandId,
      minPrice: query.minPrice,
      maxPrice: query.maxPrice,
      inStock: query.inStock,
      attrs: query.attrs,
    };

    const [attributes, brands, availability, price] = await Promise.all([
      this.attributeRepository.findFilterableByCategoryId(category.id),
      this.attributeRepository.countBrands(filterParams),
      this.attributeRepository.countInStock(filterParams),
      this.attributeRepository.findPriceRange(filterParams),
    ]);

    const attributeFilters: CategoryFilterGroupDto[] = [];

    for (const attribute of attributes) {
      const counts = await this.attributeRepository.countOptionsForAttribute(
        attribute.slug,
        attribute.options.map((option) => option.id),
        filterParams,
      );

      attributeFilters.push({
        source: 'attribute',
        id: attribute.id,
        slug: attribute.slug,
        name: attribute.name,
        inputType: attribute.inputType,
        options: attribute.options.map((option) => ({
          id: option.id,
          value: option.value,
          label: option.label,
          count: counts.get(option.id) ?? 0,
        })),
      });
    }

    const filters: CategoryFilterGroupDto[] = [
      {
        source: 'brand',
        id: null,
        slug: 'brand',
        name: 'Brand',
        inputType: AttributeInputType.MULTI_SELECT,
        options: brands.map((brand) => ({
          id: brand.id,
          value: brand.id,
          label: brand.name,
          count: brand.count,
        })),
      },
      {
        source: 'availability',
        id: null,
        slug: 'inStock',
        name: 'Availability',
        inputType: AttributeInputType.BOOLEAN,
        options: [
          {
            id: null,
            value: 'true',
            label: 'In stock',
            count: availability.inStock,
          },
        ],
      },
      ...attributeFilters,
    ];

    return ApiResponse.success(
      {
        category: {
          id: category.id,
          name: category.name,
          slug: category.slug,
        },
        price,
        filters,
      },
      'Category filters fetched successfully',
    );
  }

  private async requireCategory(categoryId: string) {
    const category = await this.categoryRepository.findById(categoryId);
    if (!category) {
      throw new NotFoundException('Category not found');
    }
    return category;
  }

  private async requireAttribute(
    categoryId: string,
    attributeId: string,
  ): Promise<CategoryAttributeWithOptions> {
    const attribute = await this.attributeRepository.findByIdForCategory(
      categoryId,
      attributeId,
    );
    if (!attribute) {
      throw new NotFoundException('Category attribute not found');
    }
    return attribute;
  }

  private async requireOption(
    attributeId: string,
    optionId: string,
  ): Promise<CategoryAttributeOption> {
    const option = await this.attributeRepository.findOptionForAttribute(
      attributeId,
      optionId,
    );
    if (!option) {
      throw new NotFoundException('Attribute option not found');
    }
    return option;
  }

  private async resolveUniqueSlug(
    categoryId: string,
    baseSlug: string,
    excludeId?: string,
  ): Promise<string> {
    const normalized = slugify(baseSlug);
    if (!normalized) {
      throw new BadRequestException('Attribute slug cannot be empty');
    }

    let candidate = normalized;
    let suffix = 2;

    while (
      await this.attributeRepository.slugExists(
        categoryId,
        candidate,
        excludeId,
      )
    ) {
      candidate = `${normalized}-${suffix}`;
      suffix += 1;
      if (suffix > 1000) {
        throw new ConflictException('Unable to generate a unique attribute slug');
      }
    }

    return candidate;
  }

  private resolveOptionValue(label: string, value?: string): string {
    const resolved = slugify(value?.trim() || label);
    if (!resolved) {
      throw new BadRequestException('Option value cannot be empty');
    }
    return resolved;
  }

  private async ensureOptionValueAvailable(
    attributeId: string,
    value: string,
    excludeId?: string,
  ): Promise<void> {
    if (
      await this.attributeRepository.optionValueExists(
        attributeId,
        value,
        excludeId,
      )
    ) {
      throw new ConflictException(
        `Option "${value}" already exists for this attribute`,
      );
    }
  }

  private assertNoDuplicateOptionValues(
    options: CreateCategoryAttributeOptionDto[],
  ): void {
    const seen = new Set<string>();
    for (const option of options) {
      const value = this.resolveOptionValue(option.label, option.value);
      if (seen.has(value)) {
        throw new BadRequestException(
          `Duplicate option value in payload: ${value}`,
        );
      }
      seen.add(value);
    }
  }

  private async assertSingleValuePerProduct(attributeId: string): Promise<void> {
    if (await this.attributeRepository.hasMultipleValuesPerProduct(attributeId)) {
      throw new BadRequestException(
        'Cannot change input type: some products have multiple values for this attribute',
      );
    }
  }

  private normalizeLabel(value: string, field: string): string {
    const normalized = value.trim().replace(/\s+/g, ' ');
    if (!normalized) {
      throw new BadRequestException(`${field} cannot be empty`);
    }
    return normalized;
  }

  private toAttributeResponse(
    attribute: CategoryAttributeWithOptions,
  ): CategoryAttributeResponseDto {
    return {
      id: attribute.id,
      categoryId: attribute.categoryId,
      name: attribute.name,
      slug: attribute.slug,
      inputType: attribute.inputType,
      isFilterable: attribute.isFilterable,
      isRequired: attribute.isRequired,
      sortOrder: attribute.sortOrder,
      options: (attribute.options ?? []).map((option) =>
        this.toOptionResponse(option),
      ),
      createdAt: attribute.createdAt,
      updatedAt: attribute.updatedAt,
    };
  }

  private toOptionResponse(
    option: CategoryAttributeOption,
  ): CategoryAttributeOptionResponseDto {
    return {
      id: option.id,
      attributeId: option.attributeId,
      label: option.label,
      value: option.value,
      sortOrder: option.sortOrder,
      createdAt: option.createdAt,
      updatedAt: option.updatedAt,
    };
  }
}
