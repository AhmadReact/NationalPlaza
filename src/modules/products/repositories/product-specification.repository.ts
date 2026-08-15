import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  Prisma,
  ProductSpecification,
} from '../../../generated/prisma/client';
import { BaseRepository } from '../../../common/repositories/base.repository';
import { PrismaService } from '../../../prisma/prisma.service';

@Injectable()
export class ProductSpecificationRepository extends BaseRepository<
  ProductSpecification,
  Prisma.ProductSpecificationCreateInput,
  Prisma.ProductSpecificationUpdateInput
> {
  constructor(private readonly prisma: PrismaService) {
    super(ProductSpecificationRepository.name);
  }

  findById(id: string): Promise<ProductSpecification | null> {
    return this.prisma.productSpecification.findUnique({ where: { id } });
  }

  findByIdForProduct(
    productId: string,
    specificationId: string,
  ): Promise<ProductSpecification | null> {
    return this.prisma.productSpecification.findFirst({
      where: { id: specificationId, productId },
    });
  }

  findMany(
    params?: Prisma.ProductSpecificationFindManyArgs,
  ): Promise<ProductSpecification[]> {
    return this.prisma.productSpecification.findMany(params);
  }

  findByProductId(productId: string): Promise<ProductSpecification[]> {
    return this.prisma.productSpecification.findMany({
      where: { productId },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
  }

  create(
    data: Prisma.ProductSpecificationCreateInput,
  ): Promise<ProductSpecification> {
    return this.prisma.productSpecification.create({ data });
  }

  update(
    id: string,
    data: Prisma.ProductSpecificationUpdateInput,
  ): Promise<ProductSpecification> {
    return this.prisma.productSpecification.update({ where: { id }, data });
  }

  delete(id: string): Promise<ProductSpecification> {
    return this.prisma.productSpecification.delete({ where: { id } });
  }

  count(params?: Prisma.ProductSpecificationCountArgs): Promise<number> {
    return this.prisma.productSpecification.count(params);
  }

  async nameExists(
    productId: string,
    name: string,
    excludeId?: string,
  ): Promise<boolean> {
    const existing = await this.prisma.productSpecification.findFirst({
      where: {
        productId,
        name: { equals: name, mode: 'insensitive' },
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      select: { id: true },
    });
    return existing !== null;
  }

  async getNextSortOrder(productId: string): Promise<number> {
    const latest = await this.prisma.productSpecification.findFirst({
      where: { productId },
      orderBy: { sortOrder: 'desc' },
      select: { sortOrder: true },
    });
    return (latest?.sortOrder ?? -1) + 1;
  }

  async replaceAll(
    productId: string,
    items: { name: string; value: string; sortOrder: number }[],
  ): Promise<ProductSpecification[]> {
    return this.prisma.$transaction(async (tx) => {
      await tx.productSpecification.deleteMany({ where: { productId } });

      if (items.length === 0) {
        return [];
      }

      await tx.productSpecification.createMany({
        data: items.map((item) => ({
          productId,
          name: item.name,
          value: item.value,
          sortOrder: item.sortOrder,
        })),
      });

      return tx.productSpecification.findMany({
        where: { productId },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      });
    });
  }

  async reorder(
    productId: string,
    items: { id: string; sortOrder: number }[],
  ): Promise<ProductSpecification[]> {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.productSpecification.findMany({
        where: { productId },
        select: { id: true },
      });
      const existingIds = new Set(existing.map((row) => row.id));

      for (const item of items) {
        if (!existingIds.has(item.id)) {
          throw new NotFoundException(
            `Product specification not found: ${item.id}`,
          );
        }
      }

      await Promise.all(
        items.map((item) =>
          tx.productSpecification.update({
            where: { id: item.id },
            data: { sortOrder: item.sortOrder },
          }),
        ),
      );

      return tx.productSpecification.findMany({
        where: { productId },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      });
    });
  }

  assertUniqueConstraint(error: unknown): never | void {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      throw new ConflictException(
        'A specification with this name already exists for the product',
      );
    }
  }
}
