import { Injectable } from '@nestjs/common';
import { Category, Prisma } from '../../../generated/prisma/client';
import { BaseRepository } from '../../../common/repositories/base.repository';
import { softDeletedSlug } from '../../../common/utils/slug.util';
import { PrismaService } from '../../../prisma/prisma.service';

const notDeleted: Prisma.CategoryWhereInput = { deletedAt: null };

export type CategoryWithRelations = Category & {
  parent: Pick<Category, 'id' | 'name' | 'slug'> | null;
  children: Pick<Category, 'id' | 'name' | 'slug'>[];
};

const categoryInclude = {
  parent: {
    select: { id: true, name: true, slug: true },
  },
  children: {
    where: { deletedAt: null },
    select: { id: true, name: true, slug: true },
    orderBy: [{ sortOrder: 'asc' as const }, { name: 'asc' as const }],
  },
} satisfies Prisma.CategoryInclude;

@Injectable()
export class CategoryRepository extends BaseRepository<
  Category,
  Prisma.CategoryCreateInput,
  Prisma.CategoryUpdateInput
> {
  constructor(private readonly prisma: PrismaService) {
    super(CategoryRepository.name);
  }

  findById(id: string): Promise<CategoryWithRelations | null> {
    return this.prisma.category.findFirst({
      where: { id, ...notDeleted },
      include: categoryInclude,
    });
  }

  findByIdIncludingDeleted(id: string): Promise<Category | null> {
    return this.prisma.category.findUnique({ where: { id } });
  }

  findBySlug(slug: string): Promise<CategoryWithRelations | null> {
    return this.prisma.category.findFirst({
      where: { slug, ...notDeleted },
      include: categoryInclude,
    });
  }

  findMany(params?: Prisma.CategoryFindManyArgs): Promise<Category[]> {
    return this.prisma.category.findMany({
      ...params,
      where: {
        ...notDeleted,
        ...params?.where,
      },
    });
  }

  create(data: Prisma.CategoryCreateInput): Promise<CategoryWithRelations> {
    return this.prisma.category.create({
      data,
      include: categoryInclude,
    });
  }

  update(
    id: string,
    data: Prisma.CategoryUpdateInput,
  ): Promise<CategoryWithRelations> {
    return this.prisma.category.update({
      where: { id },
      data,
      include: categoryInclude,
    });
  }

  delete(id: string): Promise<Category> {
    return this.softDelete(id);
  }

  async softDelete(id: string): Promise<Category> {
    const category = await this.prisma.category.findUnique({ where: { id } });
    if (!category) {
      throw new Error(`Category ${id} not found`);
    }

    return this.prisma.category.update({
      where: { id },
      data: {
        deletedAt: new Date(),
        isActive: false,
        slug: softDeletedSlug(category.slug, category.id),
      },
    });
  }

  restore(
    id: string,
    data: Prisma.CategoryUpdateInput,
  ): Promise<CategoryWithRelations> {
    return this.prisma.category.update({
      where: { id },
      data: {
        deletedAt: null,
        isActive: true,
        ...data,
      },
      include: categoryInclude,
    });
  }

  count(params?: Prisma.CategoryCountArgs): Promise<number> {
    return this.prisma.category.count({
      ...params,
      where: {
        ...notDeleted,
        ...params?.where,
      },
    });
  }

  countActiveChildren(parentId: string): Promise<number> {
    return this.prisma.category.count({
      where: {
        parentId,
        ...notDeleted,
      },
    });
  }

  async slugExists(slug: string, excludeId?: string): Promise<boolean> {
    const existing = await this.prisma.category.findFirst({
      where: {
        slug,
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      select: { id: true },
    });
    return existing !== null;
  }

  async findAncestorIds(categoryId: string): Promise<string[]> {
    const ancestors: string[] = [];
    let currentId: string | null = categoryId;

    while (currentId) {
      const current: { parentId: string | null } | null =
        await this.prisma.category.findFirst({
          where: { id: currentId, ...notDeleted },
          select: { parentId: true },
        });

      if (!current?.parentId) {
        break;
      }

      ancestors.push(current.parentId);
      currentId = current.parentId;
    }

    return ancestors;
  }

  async findPaginated(params: {
    page: number;
    limit: number;
    search?: string;
    parentId?: string | null;
    isActive?: boolean;
    showOnHome?: boolean;
  }): Promise<{ items: CategoryWithRelations[]; total: number }> {
    const { page, limit, search, parentId, isActive, showOnHome } = params;

    const where: Prisma.CategoryWhereInput = {
      ...notDeleted,
      ...(parentId === null ? { parentId: null } : {}),
      ...(typeof parentId === 'string' ? { parentId } : {}),
      ...(typeof isActive === 'boolean' ? { isActive } : {}),
      ...(typeof showOnHome === 'boolean' ? { showOnHome } : {}),
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: 'insensitive' } },
              { slug: { contains: search, mode: 'insensitive' } },
              { description: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.category.findMany({
        where,
        include: categoryInclude,
        skip: (page - 1) * limit,
        take: limit,
        orderBy:
          showOnHome === true
            ? [
                { homeSortOrder: 'asc' },
                { sortOrder: 'asc' },
                { name: 'asc' },
              ]
            : [{ sortOrder: 'asc' }, { name: 'asc' }],
      }),
      this.prisma.category.count({ where }),
    ]);

    return { items, total };
  }

  findAllActiveForTree(): Promise<Category[]> {
    return this.prisma.category.findMany({
      where: { ...notDeleted, isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
  }
}
