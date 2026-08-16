import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Brand, BrandStatus, Prisma } from '../../generated/prisma/client';
import { ApiResponse } from '../../common/response/api-response.helper';
import { LocalStorageService } from '../../common/storage/local-storage.service';
import { slugify } from '../../common/utils/slug.util';
import { BrandResponseDto } from './dto/brand-response.dto';
import { CreateBrandDto } from './dto/create-brand.dto';
import { QueryBrandsDto } from './dto/query-brands.dto';
import { UpdateBrandDto } from './dto/update-brand.dto';
import { BrandRepository } from './repositories/brand.repository';

@Injectable()
export class BrandsService {
  constructor(
    private readonly brandRepository: BrandRepository,
    private readonly storageService: LocalStorageService,
  ) {}

  async create(dto: CreateBrandDto, logo?: Express.Multer.File) {
    const name = dto.name.trim();
    const slug = await this.resolveUniqueSlug(
      dto.slug?.trim() || slugify(name),
    );

    if (!slug) {
      throw new BadRequestException(
        'Unable to generate a valid slug from name',
      );
    }

    let logoUrl: string | null = null;
    if (logo) {
      logoUrl = await this.storageService.saveImage(logo, 'brands');
    }

    try {
      const brand = await this.brandRepository.create({
        name,
        slug,
        description: dto.description?.trim() || null,
        logo: logoUrl,
        status: dto.status ?? BrandStatus.ACTIVE,
      });

      return ApiResponse.created(
        this.toBrandResponse(brand),
        'Brand created successfully',
      );
    } catch (error) {
      if (logoUrl) {
        await this.storageService.deleteByPublicUrl(logoUrl);
      }
      throw error;
    }
  }

  async findAll(query: QueryBrandsDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const { items, total } = await this.brandRepository.findPaginated({
      page,
      limit,
      search: query.search?.trim(),
      status: query.status,
    });

    return ApiResponse.paginated(
      items.map((brand) => this.toBrandResponse(brand)),
      { page, limit, total },
      'Brands fetched successfully',
    );
  }

  async findOne(id: string) {
    const brand = await this.requireBrand(id);
    return ApiResponse.success(
      this.toBrandResponse(brand),
      'Brand fetched successfully',
    );
  }

  async findBySlug(slug: string) {
    const brand = await this.brandRepository.findBySlug(slug);
    if (!brand) {
      throw new NotFoundException('Brand not found');
    }

    return ApiResponse.success(
      this.toBrandResponse(brand),
      'Brand fetched successfully',
    );
  }

  async update(id: string, dto: UpdateBrandDto, logo?: Express.Multer.File) {
    const existing = await this.requireBrand(id);
    const data: Prisma.BrandUpdateInput = {};
    let uploadedLogoUrl: string | null = null;
    const previousLogo = existing.logo;

    if (dto.name !== undefined) {
      data.name = dto.name.trim();
    }

    if (dto.slug !== undefined) {
      data.slug = await this.resolveUniqueSlug(dto.slug.trim(), id);
    }

    if (dto.description !== undefined) {
      data.description = dto.description?.trim() || null;
    }

    if (dto.status !== undefined) {
      data.status = dto.status;
    }

    if (logo) {
      uploadedLogoUrl = await this.storageService.saveImage(logo, 'brands');
      data.logo = uploadedLogoUrl;
    } else if (dto.removeLogo) {
      data.logo = null;
    }

    try {
      const brand = await this.brandRepository.update(id, data);

      if ((logo || dto.removeLogo) && previousLogo) {
        await this.storageService.deleteByPublicUrl(previousLogo);
      }

      return ApiResponse.updated(
        this.toBrandResponse(brand),
        'Brand updated successfully',
      );
    } catch (error) {
      if (uploadedLogoUrl) {
        await this.storageService.deleteByPublicUrl(uploadedLogoUrl);
      }
      throw error;
    }
  }

  async remove(id: string) {
    await this.requireBrand(id);
    await this.brandRepository.softDelete(id);

    return ApiResponse.deleted('Brand deleted successfully');
  }

  async restore(id: string) {
    const brand = await this.brandRepository.findByIdIncludingDeleted(id);
    if (!brand) {
      throw new NotFoundException('Brand not found');
    }

    if (!brand.deletedAt) {
      return ApiResponse.updated(
        this.toBrandResponse(brand),
        'Brand is not deleted',
      );
    }

    const restoredSlug = await this.resolveUniqueSlug(
      slugify(brand.name) || brand.slug.replace(/-deleted-[a-f0-9]+$/i, ''),
      id,
    );

    const restored = await this.brandRepository.restore(id, {
      slug: restoredSlug,
    });

    return ApiResponse.updated(
      this.toBrandResponse(restored),
      'Brand restored successfully',
    );
  }

  private async requireBrand(id: string): Promise<Brand> {
    const brand = await this.brandRepository.findById(id);
    if (!brand) {
      throw new NotFoundException('Brand not found');
    }
    return brand;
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

    while (await this.brandRepository.slugExists(candidate, excludeId)) {
      candidate = `${normalized}-${suffix}`;
      suffix += 1;

      if (suffix > 1000) {
        throw new ConflictException('Unable to generate a unique slug');
      }
    }

    return candidate;
  }

  private toBrandResponse(brand: Brand): BrandResponseDto {
    return {
      id: brand.id,
      name: brand.name,
      slug: brand.slug,
      description: brand.description,
      logo: brand.logo,
      status: brand.status,
      createdAt: brand.createdAt,
      updatedAt: brand.updatedAt,
    };
  }
}
