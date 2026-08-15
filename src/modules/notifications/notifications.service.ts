import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  Notification,
  NotificationChannel,
  NotificationStatus,
  Prisma,
  PushDevice,
} from '../../generated/prisma/client';
import { ApiResponse } from '../../common/response/api-response.helper';
import { AuthenticatedUser } from '../auth/interfaces/jwt-payload.interface';
import { EmailChannel } from './channels/email.channel';
import { NotificationChannelSender } from './channels/notification-channel.interface';
import { PushChannel } from './channels/push.channel';
import { SmsChannel } from './channels/sms.channel';
import {
  NotificationResponseDto,
  PushDeviceResponseDto,
  QueryNotificationsDto,
  RegisterPushDeviceDto,
  SendNotificationDto,
} from './dto/notification.dto';
import { NotificationTemplatesService } from './notification-templates.service';
import {
  NotificationRepository,
  PushDeviceRepository,
} from './repositories/notification.repository';
import { renderTemplate } from './template-renderer';

@Injectable()
export class NotificationsService {
  private readonly channels: Map<
    NotificationChannel,
    NotificationChannelSender
  >;

  constructor(
    private readonly notificationRepository: NotificationRepository,
    private readonly pushDeviceRepository: PushDeviceRepository,
    private readonly templatesService: NotificationTemplatesService,
    private readonly emailChannel: EmailChannel,
    private readonly smsChannel: SmsChannel,
    private readonly pushChannel: PushChannel,
    private readonly configService: ConfigService,
  ) {
    this.channels = new Map<NotificationChannel, NotificationChannelSender>([
      [NotificationChannel.EMAIL, this.emailChannel],
      [NotificationChannel.SMS, this.smsChannel],
      [NotificationChannel.PUSH, this.pushChannel],
    ]);
  }

  async list(query: QueryNotificationsDto = {}) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const { items, total } = await this.notificationRepository.findPaginated({
      page,
      limit,
      userId: query.userId,
      channel: query.channel,
      status: query.status,
    });

    return ApiResponse.paginated(
      items.map((item) => this.toNotificationResponse(item)),
      { page, limit, total },
      'Notifications fetched successfully',
    );
  }

  async listMine(userId: string, query: QueryNotificationsDto = {}) {
    return this.list({ ...query, userId });
  }

  async findOne(id: string) {
    const notification = await this.requireNotification(id);
    return ApiResponse.success(
      this.toNotificationResponse(notification),
      'Notification fetched successfully',
    );
  }

  async send(dto: SendNotificationDto) {
    if (!dto.userId && !dto.to && dto.channel !== NotificationChannel.PUSH) {
      throw new BadRequestException('Provide userId or to');
    }

    if (dto.channel === NotificationChannel.PUSH && dto.userId) {
      return this.sendPushToUser(dto);
    }

    const prepared = await this.prepareMessage(dto);
    const record = await this.dispatch({
      ...prepared,
      userId: dto.userId,
      channel: dto.channel,
      metadata: dto.data,
    });

    return ApiResponse.created(
      this.toNotificationResponse(record),
      record.status === NotificationStatus.SENT
        ? 'Notification sent successfully'
        : 'Notification failed to send',
    );
  }

  async resend(id: string) {
    const existing = await this.requireNotification(id);
    const record = await this.dispatch({
      userId: existing.userId ?? undefined,
      channel: existing.channel,
      recipient: existing.recipient,
      subject: existing.subject,
      body: existing.body,
      templateId: existing.templateId ?? undefined,
      metadata:
        existing.metadata && typeof existing.metadata === 'object'
          ? (existing.metadata as Record<string, unknown>)
          : undefined,
    });

    return ApiResponse.created(
      this.toNotificationResponse(record),
      record.status === NotificationStatus.SENT
        ? 'Notification resent successfully'
        : 'Notification resend failed',
    );
  }

  async registerDevice(user: AuthenticatedUser, dto: RegisterPushDeviceDto) {
    const device = await this.pushDeviceRepository.upsert({
      userId: user.id,
      token: dto.token.trim(),
      platform: dto.platform,
      label: dto.label?.trim() || null,
    });

    return ApiResponse.created(
      this.toDeviceResponse(device),
      'Push device registered successfully',
    );
  }

  async listDevices(userId: string) {
    const devices = await this.pushDeviceRepository.listByUser(userId);
    return ApiResponse.success(
      devices.map((device) => this.toDeviceResponse(device)),
      'Push devices fetched successfully',
    );
  }

  async removeDevice(userId: string, deviceId: string) {
    const device = await this.pushDeviceRepository.findByIdForUser(
      deviceId,
      userId,
    );
    if (!device) {
      throw new NotFoundException('Push device not found');
    }
    await this.pushDeviceRepository.deactivate(deviceId);
    return ApiResponse.deleted('Push device removed successfully');
  }

  private async sendPushToUser(dto: SendNotificationDto) {
    const userId = dto.userId!;
    const contact = await this.pushDeviceRepository.getUserContact(userId);
    if (!contact) {
      throw new NotFoundException('User not found');
    }

    if (!dto.ignorePreferences && !contact.pushNotifications) {
      throw new BadRequestException(
        'User has disabled push notifications',
      );
    }

    const devices = await this.pushDeviceRepository.listActiveTokens(userId);
    if (devices.length === 0) {
      throw new BadRequestException('User has no registered push devices');
    }

    const prepared = await this.prepareMessage({
      ...dto,
      to: 'devices',
      data: {
        storeName: this.configService.get<string>('invoice.companyName'),
        firstName: contact.firstName,
        lastName: contact.lastName,
        ...(dto.data ?? {}),
      },
    });

    const results: Notification[] = [];
    for (const device of devices) {
      const record = await this.dispatch({
        userId,
        channel: NotificationChannel.PUSH,
        recipient: device.token,
        subject: prepared.subject,
        body: prepared.body,
        templateId: prepared.templateId,
        metadata: {
          ...(dto.data ?? {}),
          deviceId: device.id,
          platform: device.platform,
        },
      });
      results.push(record);
      if (record.status === NotificationStatus.SENT) {
        await this.pushDeviceRepository.touch(device.id);
      }
    }

    return ApiResponse.created(
      results.map((item) => this.toNotificationResponse(item)),
      `Push dispatched to ${results.length} device(s)`,
    );
  }

  private async prepareMessage(dto: SendNotificationDto): Promise<{
    recipient: string;
    subject: string | null;
    body: string;
    templateId?: string;
  }> {
    let recipient = dto.to?.trim();
    const data: Record<string, unknown> = {
      storeName:
        this.configService.get<string>('invoice.companyName') ??
        'Electronics Store',
      ...(dto.data ?? {}),
    };

    if (dto.userId) {
      const contact = await this.pushDeviceRepository.getUserContact(
        dto.userId,
      );
      if (!contact) {
        throw new NotFoundException('User not found');
      }

      data.firstName ??= contact.firstName;
      data.lastName ??= contact.lastName;
      data.email ??= contact.email;

      if (!dto.ignorePreferences) {
        this.assertChannelAllowed(dto.channel, contact);
      }

      if (!recipient) {
        recipient = this.resolveRecipient(dto.channel, contact);
      }
    }

    if (!recipient) {
      throw new BadRequestException('Could not resolve notification recipient');
    }

    if (dto.templateCode) {
      const template = await this.templatesService.getActiveByCode(
        dto.templateCode,
        dto.channel,
      );
      return {
        recipient,
        subject: template.subject
          ? renderTemplate(template.subject, data)
          : dto.subject
            ? renderTemplate(dto.subject, data)
            : null,
        body: renderTemplate(dto.body ?? template.body, data),
        templateId: template.id,
      };
    }

    if (!dto.body?.trim()) {
      throw new BadRequestException(
        'Provide body or templateCode for the notification',
      );
    }

    if (
      (dto.channel === NotificationChannel.EMAIL ||
        dto.channel === NotificationChannel.PUSH) &&
      !dto.subject?.trim()
    ) {
      throw new BadRequestException('Subject/title is required');
    }

    return {
      recipient,
      subject: dto.subject ? renderTemplate(dto.subject, data) : null,
      body: renderTemplate(dto.body, data),
    };
  }

  private async dispatch(params: {
    userId?: string;
    channel: NotificationChannel;
    recipient: string;
    subject?: string | null;
    body: string;
    templateId?: string;
    metadata?: Record<string, unknown>;
  }): Promise<Notification> {
    const pending = await this.notificationRepository.create({
      channel: params.channel,
      status: NotificationStatus.PENDING,
      recipient: params.recipient,
      subject: params.subject ?? null,
      body: params.body,
      metadata: (params.metadata ?? undefined) as
        | Prisma.InputJsonValue
        | undefined,
      ...(params.userId
        ? { user: { connect: { id: params.userId } } }
        : {}),
      ...(params.templateId
        ? { template: { connect: { id: params.templateId } } }
        : {}),
    });

    const sender = this.channels.get(params.channel);
    if (!sender) {
      return this.notificationRepository.update(pending.id, {
        status: NotificationStatus.FAILED,
        error: `Unsupported channel ${params.channel}`,
      });
    }

    const result = await sender.send({
      to: params.recipient,
      subject: params.subject,
      body: params.body,
      metadata: params.metadata,
    });

    if (result.success) {
      return this.notificationRepository.update(pending.id, {
        status: NotificationStatus.SENT,
        providerMessageId: result.providerMessageId ?? null,
        sentAt: new Date(),
        error: null,
      });
    }

    return this.notificationRepository.update(pending.id, {
      status: NotificationStatus.FAILED,
      error: result.error ?? 'Send failed',
    });
  }

  private assertChannelAllowed(
    channel: NotificationChannel,
    contact: {
      emailNotifications: boolean;
      smsNotifications: boolean;
      pushNotifications: boolean;
    },
  ): void {
    if (channel === NotificationChannel.EMAIL && !contact.emailNotifications) {
      throw new BadRequestException('User has disabled email notifications');
    }
    if (channel === NotificationChannel.SMS && !contact.smsNotifications) {
      throw new BadRequestException('User has disabled SMS notifications');
    }
    if (channel === NotificationChannel.PUSH && !contact.pushNotifications) {
      throw new BadRequestException('User has disabled push notifications');
    }
  }

  private resolveRecipient(
    channel: NotificationChannel,
    contact: { email: string; phone: string | null },
  ): string {
    if (channel === NotificationChannel.EMAIL) {
      return contact.email;
    }
    if (channel === NotificationChannel.SMS) {
      if (!contact.phone) {
        throw new BadRequestException('User has no phone number on file');
      }
      return contact.phone;
    }
    throw new BadRequestException(
      'Push requires registered devices; use userId without `to`',
    );
  }

  private async requireNotification(id: string): Promise<Notification> {
    const notification = await this.notificationRepository.findById(id);
    if (!notification) {
      throw new NotFoundException('Notification not found');
    }
    return notification;
  }

  private toNotificationResponse(
    notification: Notification,
  ): NotificationResponseDto {
    return {
      id: notification.id,
      userId: notification.userId,
      templateId: notification.templateId,
      channel: notification.channel,
      status: notification.status,
      recipient: notification.recipient,
      subject: notification.subject,
      body: notification.body,
      error: notification.error,
      providerMessageId: notification.providerMessageId,
      metadata: notification.metadata,
      sentAt: notification.sentAt,
      createdAt: notification.createdAt,
    };
  }

  private toDeviceResponse(device: PushDevice): PushDeviceResponseDto {
    return {
      id: device.id,
      token: device.token,
      platform: device.platform,
      label: device.label,
      isActive: device.isActive,
      lastUsedAt: device.lastUsedAt,
      createdAt: device.createdAt,
    };
  }
}
