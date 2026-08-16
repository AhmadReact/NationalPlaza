import { Injectable } from '@nestjs/common';
import {
  AttributeInputType,
  Prisma,
  ProductAttributeValue,
} from '../../../generated/prisma/client';
import { BaseRepository } from '../../../common/repositories/base.repository';
import { PrismaService } from '../../../prisma/prisma.service';

const valueInclude = {
  attribute: {
    select: {
      id: true,
      name: true,
      slug: true,
      inputType: true,
      isRequired: true,
      categoryId: true,
    },
  },
  option: {
    select: {
      id: true,
      label: true,
      value: true,
      attributeId: true,
    },
  },
} satisfies Prisma.ProductAttributeValueInclude;

export type ProductAttributeValueWithRelations = ProductAttributeValue & {
  attribute: {
    id: string;
    name: string;
    slug: string;
    inputType: AttributeInputType;
    isRequired: boolean;
    categoryId: string;
  };
  option: {
    id: string;
    label: string;
    value: string;
    attributeId: string;
  };
};

@Injectable()
export class ProductAttributeValueRepository extends BaseRepository<
  ProductAttributeValue,
  Prisma.ProductAttributeValueCreateInput,
  Prisma.ProductAttributeValueUpdateInput
> {
  constructor(private readonly prisma: PrismaService) {
    super(ProductAttributeValueRepository.name);
  }

  findById(
    id: string,
  ): Promise<ProductAttributeValueWithRelations | null> {
    return this.prisma.productAttributeValue.findUnique({
      where: { id },
      include: valueInclude,
    });
  }

  findMany(
    params?: Prisma.ProductAttributeValueFindManyArgs,
  ): Promise<ProductAttributeValue[]> {
    return this.prisma.productAttributeValue.findMany(params);
  }

  findByProductId(
    productId: string,
  ): Promise<ProductAttributeValueWithRelations[]> {
    return this.prisma.productAttributeValue.findMany({
      where: { productId },
      include: valueInclude,
      orderBy: [
        { attribute: { sortOrder: 'asc' } },
        { option: { sortOrder: 'asc' } },
      ],
    });
  }

  create(
    data: Prisma.ProductAttributeValueCreateInput,
  ): Promise<ProductAttributeValueWithRelations> {
    return this.prisma.productAttributeValue.create({
      data,
      include: valueInclude,
    });
  }

  update(
    id: string,
    data: Prisma.ProductAttributeValueUpdateInput,
  ): Promise<ProductAttributeValueWithRelations> {
    return this.prisma.productAttributeValue.update({
      where: { id },
      data,
      include: valueInclude,
    });
  }

  delete(id: string): Promise<ProductAttributeValue> {
    return this.prisma.productAttributeValue.delete({ where: { id } });
  }

  deleteByProductId(productId: string): Promise<Prisma.BatchPayload> {
    return this.prisma.productAttributeValue.deleteMany({
      where: { productId },
    });
  }

  count(params?: Prisma.ProductAttributeValueCountArgs): Promise<number> {
    return this.prisma.productAttributeValue.count(params);
  }

  async replaceAll(
    productId: string,
    items: Array<{ attributeId: string; optionId: string }>,
  ): Promise<ProductAttributeValueWithRelations[]> {
    return this.prisma.$transaction(async (tx) => {
      await tx.productAttributeValue.deleteMany({ where: { productId } });

      if (items.length === 0) {
        return [];
      }

      await tx.productAttributeValue.createMany({
        data: items.map((item) => ({
          productId,
          attributeId: item.attributeId,
          optionId: item.optionId,
        })),
      });

      return tx.productAttributeValue.findMany({
        where: { productId },
        include: valueInclude,
        orderBy: [
          { attribute: { sortOrder: 'asc' } },
          { option: { sortOrder: 'asc' } },
        ],
      });
    });
  }
}
