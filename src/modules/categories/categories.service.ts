import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Category, Prisma } from '../../generated/prisma/client';
import { ApiResponse } from '../../common/response/api-response.helper';
import { slugify } from '../../common/utils/slug.util';
import {
  CategoryResponseDto,
  CategoryTreeNodeDto,
} from './dto/category-response.dto';
import { CreateCategoryDto } from './dto/create-category.dto';
import { QueryCategoriesDto } from './dto/query-categories.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';
import {
  CategoryRepository,
  CategoryWithRelations,
} from './repositories/category.repository';

@Injectable()
export class CategoriesService {
  constructor(private readonly categoryRepository: CategoryRepository) {}

  async create(dto: CreateCategoryDto) {
    const name = dto.name.trim();
    const slug = await this.resolveUniqueSlug(
      dto.slug?.trim() || slugify(name),
    );

    if (!slug) {
      throw new BadRequestException(
        'Unable to generate a valid slug from name',
      );
    }

    if (dto.parentId) {
      await this.requireCategory(dto.parentId);
    }

    const category = await this.categoryRepository.create({
      name,
      slug,
      description: dto.description?.trim() || null,
      image: dto.image?.trim() || null,
      isActive: dto.isActive ?? true,
      sortOrder: dto.sortOrder ?? 0,
      showOnHome: dto.showOnHome ?? false,
      homeSortOrder: dto.homeSortOrder ?? 0,
      ...(dto.parentId ? { parent: { connect: { id: dto.parentId } } } : {}),
    });

    return ApiResponse.created(
      this.toCategoryResponse(category),
      'Category created successfully',
    );
  }

  async findAll(query: QueryCategoriesDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const { items, total } = await this.categoryRepository.findPaginated({
      page,
      limit,
      search: query.search?.trim(),
      parentId: query.parentId,
      isActive: query.isActive,
      showOnHome: query.showOnHome,
    });

    return ApiResponse.paginated(
      items.map((category) => this.toCategoryResponse(category)),
      { page, limit, total },
      'Categories fetched successfully',
    );
  }

  async findTree() {
    const categories = await this.categoryRepository.findAllActiveForTree();
    const tree = this.buildTree(categories);

    return ApiResponse.success(tree, 'Category tree fetched successfully');
  }

  async findOne(id: string) {
    const category = await this.requireCategory(id);
    return ApiResponse.success(
      this.toCategoryResponse(category),
      'Category fetched successfully',
    );
  }

  async findBySlug(slug: string) {
    const category = await this.categoryRepository.findBySlug(slug);
    if (!category) {
      throw new NotFoundException('Category not found');
    }

    return ApiResponse.success(
      this.toCategoryResponse(category),
      'Category fetched successfully',
    );
  }

  async update(id: string, dto: UpdateCategoryDto) {
    await this.requireCategory(id);

    const data: Prisma.CategoryUpdateInput = {};

    if (dto.name !== undefined) {
      data.name = dto.name.trim();
    }

    if (dto.slug !== undefined) {
      data.slug = await this.resolveUniqueSlug(dto.slug.trim(), id);
    } else if (dto.name !== undefined && dto.slug === undefined) {
      // Keep existing slug unless explicitly provided — do not auto-rename on name change
    }

    if (dto.description !== undefined) {
      data.description = dto.description?.trim() || null;
    }

    if (dto.image !== undefined) {
      data.image = dto.image?.trim() || null;
    }

    if (dto.isActive !== undefined) {
      data.isActive = dto.isActive;
    }

    if (dto.sortOrder !== undefined) {
      data.sortOrder = dto.sortOrder;
    }

    if (dto.showOnHome !== undefined) {
      data.showOnHome = dto.showOnHome;
    }

    if (dto.homeSortOrder !== undefined) {
      data.homeSortOrder = dto.homeSortOrder;
    }

    if (dto.parentId !== undefined) {
      if (dto.parentId === null) {
        data.parent = { disconnect: true };
      } else {
        if (dto.parentId === id) {
          throw new BadRequestException('Category cannot be its own parent');
        }

        await this.requireCategory(dto.parentId);
        await this.assertNoCircularParent(id, dto.parentId);
        data.parent = { connect: { id: dto.parentId } };
      }
    }

    const category = await this.categoryRepository.update(id, data);

    return ApiResponse.updated(
      this.toCategoryResponse(category),
      'Category updated successfully',
    );
  }

  async remove(id: string) {
    await this.requireCategory(id);
    const childCount = await this.categoryRepository.countActiveChildren(id);

    if (childCount > 0) {
      throw new BadRequestException(
        'Cannot delete a category that has active child categories',
      );
    }

    await this.categoryRepository.softDelete(id);

    return ApiResponse.deleted('Category deleted successfully');
  }

  async restore(id: string) {
    const category = await this.categoryRepository.findByIdIncludingDeleted(id);
    if (!category) {
      throw new NotFoundException('Category not found');
    }

    if (!category.deletedAt) {
      const active = await this.requireCategory(id);
      return ApiResponse.updated(
        this.toCategoryResponse(active),
        'Category is not deleted',
      );
    }

    if (category.parentId) {
      const parent = await this.categoryRepository.findById(category.parentId);
      if (!parent) {
        throw new BadRequestException(
          'Cannot restore category because its parent is missing or deleted',
        );
      }
    }

    const restoredSlug = await this.resolveUniqueSlug(
      slugify(category.name) ||
        category.slug.replace(/-deleted-[a-f0-9]+$/i, ''),
      id,
    );

    const restored = await this.categoryRepository.restore(id, {
      slug: restoredSlug,
    });

    return ApiResponse.updated(
      this.toCategoryResponse(restored),
      'Category restored successfully',
    );
  }

  private async requireCategory(id: string): Promise<CategoryWithRelations> {
    const category = await this.categoryRepository.findById(id);
    if (!category) {
      throw new NotFoundException('Category not found');
    }
    return category;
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

    while (await this.categoryRepository.slugExists(candidate, excludeId)) {
      candidate = `${normalized}-${suffix}`;
      suffix += 1;

      if (suffix > 1000) {
        throw new ConflictException('Unable to generate a unique slug');
      }
    }

    return candidate;
  }

  private async assertNoCircularParent(
    categoryId: string,
    newParentId: string,
  ): Promise<void> {
    const ancestorIds =
      await this.categoryRepository.findAncestorIds(newParentId);

    if (ancestorIds.includes(categoryId) || newParentId === categoryId) {
      throw new BadRequestException(
        'Cannot set parent: would create a circular category hierarchy',
      );
    }
  }

  private buildTree(categories: Category[]): CategoryTreeNodeDto[] {
    const nodes = new Map<string, CategoryTreeNodeDto>();

    for (const category of categories) {
      nodes.set(category.id, {
        id: category.id,
        name: category.name,
        slug: category.slug,
        description: category.description,
        image: category.image,
        isActive: category.isActive,
        sortOrder: category.sortOrder,
        showOnHome: category.showOnHome,
        homeSortOrder: category.homeSortOrder,
        updatedAt: category.updatedAt,
        children: [],
      });
    }

    const roots: CategoryTreeNodeDto[] = [];

    for (const category of categories) {
      const node = nodes.get(category.id)!;
      if (category.parentId && nodes.has(category.parentId)) {
        nodes.get(category.parentId)!.children.push(node);
      } else {
        roots.push(node);
      }
    }

    return roots;
  }

  private toCategoryResponse(
    category: CategoryWithRelations,
  ): CategoryResponseDto {
    return {
      id: category.id,
      name: category.name,
      slug: category.slug,
      description: category.description,
      image: category.image,
      parentId: category.parentId,
      parent: category.parent
        ? {
            id: category.parent.id,
            name: category.parent.name,
            slug: category.parent.slug,
          }
        : null,
      children: category.children?.map((child) => ({
        id: child.id,
        name: child.name,
        slug: child.slug,
      })),
      isActive: category.isActive,
      sortOrder: category.sortOrder,
      showOnHome: category.showOnHome,
      homeSortOrder: category.homeSortOrder,
      createdAt: category.createdAt,
      updatedAt: category.updatedAt,
    };
  }
}
