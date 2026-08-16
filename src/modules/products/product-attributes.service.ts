import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AttributeInputType } from '../../generated/prisma/client';
import { ApiResponse } from '../../common/response/api-response.helper';
import { CategoryAttributeRepository } from '../categories/repositories/category-attribute.repository';
import { ProductAttributeValueResponseDto } from './dto/product-attribute-response.dto';
import {
  ProductAttributeValueInputDto,
  ReplaceProductAttributeValuesDto,
} from './dto/product-attribute.dto';
import {
  ProductAttributeValueRepository,
  ProductAttributeValueWithRelations,
} from './repositories/product-attribute-value.repository';
import { ProductRepository } from './repositories/product.repository';

export type ResolvedAttributeValue = {
  attributeId: string;
  optionId: string;
};

@Injectable()
export class ProductAttributesService {
  constructor(
    private readonly productRepository: ProductRepository,
    private readonly valueRepository: ProductAttributeValueRepository,
    private readonly attributeRepository: CategoryAttributeRepository,
  ) {}

  async findAll(productId: string) {
    await this.requireProduct(productId);
    const values = await this.valueRepository.findByProductId(productId);

    return ApiResponse.success(
      values.map((value) => this.toResponse(value)),
      'Product attribute values fetched successfully',
    );
  }

  async replaceAll(productId: string, dto: ReplaceProductAttributeValuesDto) {
    const product = await this.requireProduct(productId);
    const rows = await this.validateAndFlatten(
      product.categoryId,
      dto.items,
    );

    const values = await this.valueRepository.replaceAll(productId, rows);

    return ApiResponse.updated(
      values.map((value) => this.toResponse(value)),
      'Product attribute values saved successfully',
    );
  }

  async validateAndFlatten(
    categoryId: string,
    items: ProductAttributeValueInputDto[],
    options?: { requireRequired?: boolean },
  ): Promise<ResolvedAttributeValue[]> {
    const attributes =
      await this.attributeRepository.findByCategoryId(categoryId);
    const attributeById = new Map(
      attributes.map((attribute) => [attribute.id, attribute]),
    );

    if (new Set(items.map((item) => item.attributeId)).size !== items.length) {
      throw new BadRequestException(
        'Duplicate attributeId in attribute values payload',
      );
    }

    const rows: ResolvedAttributeValue[] = [];
    const seenAttributes = new Set<string>();

    for (const item of items) {
      const attribute = attributeById.get(item.attributeId);
      if (!attribute) {
        throw new BadRequestException(
          `Attribute ${item.attributeId} does not belong to this product category`,
        );
      }

      seenAttributes.add(attribute.id);
      const uniqueOptionIds = [...new Set(item.optionIds)];

      if (uniqueOptionIds.length === 0) {
        if (attribute.isRequired && options?.requireRequired !== false) {
          throw new BadRequestException(
            `Attribute "${attribute.name}" is required`,
          );
        }
        continue;
      }

      if (
        attribute.inputType !== AttributeInputType.MULTI_SELECT &&
        uniqueOptionIds.length > 1
      ) {
        throw new BadRequestException(
          `Attribute "${attribute.name}" allows only one option`,
        );
      }

      const optionById = new Map(
        attribute.options.map((option) => [option.id, option]),
      );

      for (const optionId of uniqueOptionIds) {
        const option = optionById.get(optionId);
        if (!option) {
          throw new BadRequestException(
            `Option ${optionId} does not belong to attribute "${attribute.name}"`,
          );
        }

        rows.push({ attributeId: attribute.id, optionId: option.id });
      }
    }

    if (options?.requireRequired !== false) {
      for (const attribute of attributes) {
        if (attribute.isRequired && !seenAttributes.has(attribute.id)) {
          throw new BadRequestException(
            `Attribute "${attribute.name}" is required`,
          );
        }
      }
    }

    return rows;
  }

  toResponse(
    value: ProductAttributeValueWithRelations,
  ): ProductAttributeValueResponseDto {
    return {
      id: value.id,
      productId: value.productId,
      attributeId: value.attributeId,
      optionId: value.optionId,
      attribute: {
        id: value.attribute.id,
        name: value.attribute.name,
        slug: value.attribute.slug,
        inputType: value.attribute.inputType,
      },
      option: {
        id: value.option.id,
        label: value.option.label,
        value: value.option.value,
      },
      createdAt: value.createdAt,
      updatedAt: value.updatedAt,
    };
  }

  private async requireProduct(productId: string) {
    const product = await this.productRepository.findById(productId);
    if (!product) {
      throw new NotFoundException('Product not found');
    }
    return product;
  }
}
