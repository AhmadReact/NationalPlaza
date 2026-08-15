import { Injectable } from '@nestjs/common';
import {
  Notification,
  NotificationChannel,
  NotificationStatus,
  NotificationTemplate,
  Prisma,
  PushDevice,
  PushPlatform,
} from '../../../generated/prisma/client';
import { BaseRepository } from '../../../common/repositories/base.repository';
import { softDeletedSlug } from '../../../common/utils/slug.util';
import { PrismaService } from '../../../prisma/prisma.service';

const notDeletedTemplate: Prisma.NotificationTemplateWhereInput = {
  deletedAt: null,
};

@Injectable()
export class NotificationTemplateRepository extends BaseRepository<
  NotificationTemplate,
  Prisma.NotificationTemplateCreateInput,
  Prisma.NotificationTemplateUpdateInput
> {
  constructor(private readonly prisma: PrismaService) {
    super(NotificationTemplateRepository.name);
  }

  findById(id: string): Promise<NotificationTemplate | null> {
    return this.prisma.notificationTemplate.findFirst({
      where: { id, ...notDeletedTemplate },
    });
  }

  findByCodeAndChannel(
    code: string,
    channel: NotificationChannel,
    options?: { activeOnly?: boolean },
  ): Promise<NotificationTemplate | null> {
    return this.prisma.notificationTemplate.findFirst({
      where: {
        code: code.toUpperCase(),
        channel,
        ...notDeletedTemplate,
        ...(options?.activeOnly === false ? {} : { isActive: true }),
      },
    });
  }

  findMany(
    params?: Prisma.NotificationTemplateFindManyArgs,
  ): Promise<NotificationTemplate[]> {
    return this.prisma.notificationTemplate.findMany(params);
  }

  list(channel?: NotificationChannel): Promise<NotificationTemplate[]> {
    return this.prisma.notificationTemplate.findMany({
      where: {
        ...notDeletedTemplate,
        ...(channel ? { channel } : {}),
      },
      orderBy: [{ channel: 'asc' }, { code: 'asc' }],
    });
  }

  create(
    data: Prisma.NotificationTemplateCreateInput,
  ): Promise<NotificationTemplate> {
    return this.prisma.notificationTemplate.create({ data });
  }

  update(
    id: string,
    data: Prisma.NotificationTemplateUpdateInput,
  ): Promise<NotificationTemplate> {
    return this.prisma.notificationTemplate.update({ where: { id }, data });
  }

  async softDelete(id: string): Promise<NotificationTemplate> {
    const existing = await this.findById(id);
    if (!existing) {
      throw new Error('TEMPLATE_NOT_FOUND');
    }
    return this.prisma.notificationTemplate.update({
      where: { id },
      data: {
        deletedAt: new Date(),
        isActive: false,
        code: softDeletedSlug(existing.code, id),
      },
    });
  }

  delete(id: string): Promise<NotificationTemplate> {
    return this.softDelete(id);
  }

  count(params?: Prisma.NotificationTemplateCountArgs): Promise<number> {
    return this.prisma.notificationTemplate.count(params);
  }
}

@Injectable()
export class NotificationRepository extends BaseRepository<
  Notification,
  Prisma.NotificationCreateInput,
  Prisma.NotificationUpdateInput
> {
  constructor(private readonly prisma: PrismaService) {
    super(NotificationRepository.name);
  }

  findById(id: string): Promise<Notification | null> {
    return this.prisma.notification.findUnique({ where: { id } });
  }

  findMany(
    params?: Prisma.NotificationFindManyArgs,
  ): Promise<Notification[]> {
    return this.prisma.notification.findMany(params);
  }

  create(data: Prisma.NotificationCreateInput): Promise<Notification> {
    return this.prisma.notification.create({ data });
  }

  update(
    id: string,
    data: Prisma.NotificationUpdateInput,
  ): Promise<Notification> {
    return this.prisma.notification.update({ where: { id }, data });
  }

  delete(id: string): Promise<Notification> {
    return this.prisma.notification.delete({ where: { id } });
  }

  count(params?: Prisma.NotificationCountArgs): Promise<number> {
    return this.prisma.notification.count(params);
  }

  async findPaginated(params: {
    page: number;
    limit: number;
    userId?: string;
    channel?: NotificationChannel;
    status?: NotificationStatus;
  }): Promise<{ items: Notification[]; total: number }> {
    const { page, limit, userId, channel, status } = params;
    const where: Prisma.NotificationWhereInput = {
      ...(userId ? { userId } : {}),
      ...(channel ? { channel } : {}),
      ...(status ? { status } : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.notification.count({ where }),
    ]);

    return { items, total };
  }
}

@Injectable()
export class PushDeviceRepository {
  constructor(private readonly prisma: PrismaService) {}

  findByIdForUser(id: string, userId: string): Promise<PushDevice | null> {
    return this.prisma.pushDevice.findFirst({
      where: { id, userId },
    });
  }

  findByToken(token: string): Promise<PushDevice | null> {
    return this.prisma.pushDevice.findUnique({ where: { token } });
  }

  listByUser(userId: string): Promise<PushDevice[]> {
    return this.prisma.pushDevice.findMany({
      where: { userId, isActive: true },
      orderBy: { updatedAt: 'desc' },
    });
  }

  listActiveTokens(userId: string): Promise<PushDevice[]> {
    return this.prisma.pushDevice.findMany({
      where: { userId, isActive: true },
    });
  }

  upsert(params: {
    userId: string;
    token: string;
    platform: PushPlatform;
    label?: string | null;
  }): Promise<PushDevice> {
    return this.prisma.pushDevice.upsert({
      where: { token: params.token },
      create: {
        token: params.token,
        platform: params.platform,
        label: params.label ?? null,
        user: { connect: { id: params.userId } },
        lastUsedAt: new Date(),
      },
      update: {
        userId: params.userId,
        platform: params.platform,
        label: params.label ?? null,
        isActive: true,
        lastUsedAt: new Date(),
      },
    });
  }

  deactivate(id: string): Promise<PushDevice> {
    return this.prisma.pushDevice.update({
      where: { id },
      data: { isActive: false },
    });
  }

  touch(id: string): Promise<PushDevice> {
    return this.prisma.pushDevice.update({
      where: { id },
      data: { lastUsedAt: new Date() },
    });
  }

  async getUserContact(userId: string): Promise<{
    id: string;
    email: string;
    phone: string | null;
    firstName: string;
    lastName: string;
    emailNotifications: boolean;
    smsNotifications: boolean;
    pushNotifications: boolean;
  } | null> {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: {
        id: true,
        email: true,
        phone: true,
        firstName: true,
        lastName: true,
        preferences: {
          select: {
            emailNotifications: true,
            smsNotifications: true,
            pushNotifications: true,
          },
        },
      },
    });

    if (!user) {
      return null;
    }

    return {
      id: user.id,
      email: user.email,
      phone: user.phone,
      firstName: user.firstName,
      lastName: user.lastName,
      emailNotifications: user.preferences?.emailNotifications ?? true,
      smsNotifications: user.preferences?.smsNotifications ?? false,
      pushNotifications: user.preferences?.pushNotifications ?? true,
    };
  }
}
