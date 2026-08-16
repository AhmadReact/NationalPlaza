import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  NotificationChannel,
  NotificationTemplate,
} from '../../generated/prisma/client';
import { ApiResponse } from '../../common/response/api-response.helper';
import {
  CreateNotificationTemplateDto,
  NotificationTemplateResponseDto,
  PreviewTemplateDto,
  QueryTemplatesDto,
  UpdateNotificationTemplateDto,
} from './dto/notification.dto';
import { NotificationTemplateRepository } from './repositories/notification.repository';
import { extractTemplateVariables, renderTemplate } from './template-renderer';

@Injectable()
export class NotificationTemplatesService {
  constructor(
    private readonly templateRepository: NotificationTemplateRepository,
  ) {}

  async list(query: QueryTemplatesDto = {}) {
    const items = await this.templateRepository.list(query.channel);
    return ApiResponse.success(
      items.map((item) => this.toResponse(item)),
      'Notification templates fetched successfully',
    );
  }

  async findOne(id: string) {
    const template = await this.requireTemplate(id);
    return ApiResponse.success(
      this.toResponse(template),
      'Notification template fetched successfully',
    );
  }

  async create(dto: CreateNotificationTemplateDto) {
    this.assertSubjectForChannel(dto.channel, dto.subject);
    const code = dto.code.trim().toUpperCase();

    const existing = await this.templateRepository.findByCodeAndChannel(
      code,
      dto.channel,
      { activeOnly: false },
    );
    if (existing) {
      throw new ConflictException(
        `Template "${code}" already exists for ${dto.channel}`,
      );
    }

    const template = await this.templateRepository.create({
      code,
      name: dto.name.trim(),
      description: dto.description?.trim() || null,
      channel: dto.channel,
      subject: dto.subject?.trim() || null,
      body: dto.body,
      isActive: dto.isActive ?? true,
    });

    return ApiResponse.created(
      this.toResponse(template),
      'Notification template created successfully',
    );
  }

  async update(id: string, dto: UpdateNotificationTemplateDto) {
    const existing = await this.requireTemplate(id);
    const channel = dto.channel ?? existing.channel;
    const subject =
      dto.subject !== undefined ? dto.subject : (existing.subject ?? undefined);
    this.assertSubjectForChannel(channel, subject);

    if (dto.code !== undefined || dto.channel !== undefined) {
      const code = (dto.code ?? existing.code).trim().toUpperCase();
      const conflict = await this.templateRepository.findByCodeAndChannel(
        code,
        channel,
        { activeOnly: false },
      );
      if (conflict && conflict.id !== id) {
        throw new ConflictException(
          `Template "${code}" already exists for ${channel}`,
        );
      }
    }

    const template = await this.templateRepository.update(id, {
      ...(dto.code !== undefined
        ? { code: dto.code.trim().toUpperCase() }
        : {}),
      ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
      ...(dto.description !== undefined
        ? { description: dto.description?.trim() || null }
        : {}),
      ...(dto.channel !== undefined ? { channel: dto.channel } : {}),
      ...(dto.subject !== undefined
        ? { subject: dto.subject?.trim() || null }
        : {}),
      ...(dto.body !== undefined ? { body: dto.body } : {}),
      ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
    });

    return ApiResponse.updated(
      this.toResponse(template),
      'Notification template updated successfully',
    );
  }

  async remove(id: string) {
    await this.requireTemplate(id);
    await this.templateRepository.softDelete(id);
    return ApiResponse.deleted('Notification template deleted successfully');
  }

  async preview(id: string, dto: PreviewTemplateDto) {
    const template = await this.requireTemplate(id);
    const data = dto.data ?? {};
    return ApiResponse.success(
      {
        channel: template.channel,
        subject: template.subject
          ? renderTemplate(template.subject, data)
          : null,
        body: renderTemplate(template.body, data),
        variables: extractTemplateVariables(
          `${template.subject ?? ''}\n${template.body}`,
        ),
      },
      'Template preview rendered successfully',
    );
  }

  async getActiveByCode(
    code: string,
    channel: NotificationChannel,
  ): Promise<NotificationTemplate> {
    const template = await this.templateRepository.findByCodeAndChannel(
      code,
      channel,
    );
    if (!template) {
      throw new NotFoundException(
        `Active template "${code}" not found for ${channel}`,
      );
    }
    return template;
  }

  private async requireTemplate(id: string): Promise<NotificationTemplate> {
    const template = await this.templateRepository.findById(id);
    if (!template) {
      throw new NotFoundException('Notification template not found');
    }
    return template;
  }

  private assertSubjectForChannel(
    channel: NotificationChannel,
    subject?: string | null,
  ): void {
    if (
      (channel === NotificationChannel.EMAIL ||
        channel === NotificationChannel.PUSH) &&
      !subject?.trim()
    ) {
      throw new BadRequestException(
        `Subject/title is required for ${channel} templates`,
      );
    }
  }

  private toResponse(
    template: NotificationTemplate,
  ): NotificationTemplateResponseDto {
    return {
      id: template.id,
      code: template.code,
      name: template.name,
      description: template.description,
      channel: template.channel,
      subject: template.subject,
      body: template.body,
      isActive: template.isActive,
      variables: extractTemplateVariables(
        `${template.subject ?? ''}\n${template.body}`,
      ),
      createdAt: template.createdAt,
      updatedAt: template.updatedAt,
    };
  }
}
