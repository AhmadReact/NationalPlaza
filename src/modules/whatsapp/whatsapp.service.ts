import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  OrderStatus,
  WhatsAppEventType,
  WhatsAppNotification,
  WhatsAppNotificationStatus,
} from '../../generated/prisma/client';
import { ApiResponse } from '../../common/response/api-response.helper';
import {
  OrderNotificationPayload,
  OrderStatusChangedEvent,
} from '../orders/events/order.events';
import {
  QueryWhatsAppNotificationsDto,
  WhatsAppHealthResponseDto,
  WhatsAppTestMessageDto,
  WhatsAppTestType,
} from './dto/whatsapp.dto';
import {
  WhatsAppNotificationRepository,
  WhatsAppNotificationWithOrder,
} from './repositories/whatsapp-notification.repository';
import { maskPhoneNumber, normalizePhoneNumber } from './utils/phone.util';
import {
  sanitizeErrorMessage,
  sanitizeTemplateParam,
  formatOrderTotal,
} from './utils/sanitize.util';
import { WhatsAppMetaClient } from './whatsapp-meta.client';

const MAX_DISPATCH_ATTEMPTS = 5;
const STALE_PENDING_MS = 5 * 60 * 1000;

@Injectable()
export class WhatsAppService {
  private readonly logger = new Logger(WhatsAppService.name);

  constructor(
    private readonly configService: ConfigService,
    private readonly repository: WhatsAppNotificationRepository,
    private readonly metaClient: WhatsAppMetaClient,
  ) {}

  getHealth(): WhatsAppHealthResponseDto {
    const accessTokenConfigured = Boolean(
      this.configService.get<string>('whatsapp.accessToken')?.trim(),
    );
    const phoneNumberIdConfigured = Boolean(
      this.configService.get<string>('whatsapp.phoneNumberId')?.trim(),
    );
    const businessAccountIdConfigured = Boolean(
      this.configService.get<string>('whatsapp.businessAccountId')?.trim(),
    );
    const webhookVerifyTokenConfigured = Boolean(
      this.configService.get<string>('whatsapp.webhookVerifyToken')?.trim(),
    );

    return {
      configured: accessTokenConfigured,
      phoneNumberIdConfigured,
      businessAccountIdConfigured,
      webhookVerifyTokenConfigured,
    };
  }

  async sendTextMessage(phoneNumber: string, message: string) {
    return this.sendTestMessage({
      phoneNumber,
      message,
      type: WhatsAppTestType.TEXT,
    });
  }

  async sendTestMessage(dto: WhatsAppTestMessageDto) {
    const to = normalizePhoneNumber(dto.phoneNumber);
    if (!to) {
      throw new BadRequestException('Invalid phone number');
    }

    if (!this.isConfigured()) {
      throw new BadRequestException('WhatsApp Cloud API is not configured');
    }

    const type = dto.type ?? WhatsAppTestType.TEMPLATE;
    const language =
      this.configService.get<string>('whatsapp.templateLanguage') ?? 'en_US';

    if (type === WhatsAppTestType.TEMPLATE) {
      const templateName =
        dto.templateName?.trim() ||
        this.configService.get<string>('whatsapp.testTemplate')?.trim() ||
        'hello_world';

      const payload = this.metaClient.buildTemplateMessage(
        to,
        templateName,
        language,
        [],
      );
      const result = await this.metaClient.sendMessage(payload);

      if (!result.success) {
        this.logger.warn(
          `Test template failed to ${maskPhoneNumber(to)}: ${result.error}`,
        );
        throw new BadRequestException(
          result.error ||
            'WhatsApp template could not be sent. Check server logs for details.',
        );
      }

      this.logger.log(
        `Test template ${templateName} accepted for ${maskPhoneNumber(to)} messageId=${result.messageId ?? 'unknown'}`,
      );

      return ApiResponse.success(
        {
          messageId: result.messageId ?? null,
          waId: result.waId ?? null,
          to,
          type,
          templateName,
          status: 'ACCEPTED',
          warning: null,
        },
        'WhatsApp test template accepted by Meta. Delivery still depends on the number being on WhatsApp and (in Dev mode) on the allowed recipients list.',
      );
    }

    const body = sanitizeTemplateParam(dto.message);
    if (body === '-') {
      throw new BadRequestException('Message body is required for text tests');
    }

    const payload = this.metaClient.buildTextMessage(to, body);
    const result = await this.metaClient.sendMessage(payload);

    if (!result.success) {
      this.logger.warn(
        `Test text message failed to ${maskPhoneNumber(to)}: ${result.error}`,
      );
      throw new BadRequestException(
        result.error ||
          'WhatsApp message could not be sent. Check server logs for details.',
      );
    }

    this.logger.log(
      `Test text message accepted for ${maskPhoneNumber(to)} messageId=${result.messageId ?? 'unknown'}`,
    );

    return ApiResponse.success(
      {
        messageId: result.messageId ?? null,
        waId: result.waId ?? null,
        to,
        type,
        templateName: null,
        status: 'ACCEPTED',
        warning:
          'Meta accepted this free-form text. It is only delivered if the recipient messaged your business number in the last 24 hours. Use { "type": "template" } (hello_world) to test business-initiated delivery.',
      },
      'WhatsApp test text accepted by Meta. This does not guarantee the phone received it.',
    );
  }

  async sendTemplateMessage(
    phoneNumber: string,
    templateName: string,
    languageCode: string,
    parameters: string[],
  ) {
    const to = normalizePhoneNumber(phoneNumber);
    if (!to) {
      throw new BadRequestException('Invalid phone number');
    }

    const payload = this.metaClient.buildTemplateMessage(
      to,
      templateName,
      languageCode,
      parameters.map((value) => sanitizeTemplateParam(value)),
    );
    return this.metaClient.sendMessage(payload);
  }

  async sendAuthenticationOtp(phoneNumber: string, otp: string): Promise<void> {
    const to = normalizePhoneNumber(phoneNumber);
    if (!to) {
      throw new BadRequestException(
        'A valid WhatsApp phone number is required to verify your order',
      );
    }

    if (!this.isConfigured()) {
      throw new BadRequestException('WhatsApp Cloud API is not configured');
    }

    const templateName = this.getTemplateName('checkoutOtp');
    if (!templateName) {
      throw new BadRequestException(
        'WhatsApp checkout OTP template is not configured',
      );
    }

    const language =
      this.configService.get<string>('whatsapp.templateLanguage') ?? 'en_US';
    const payload = this.metaClient.buildAuthenticationOtpMessage(
      to,
      templateName,
      language,
      otp,
    );
    const result = await this.metaClient.sendMessage(payload);

    if (!result.success) {
      this.logger.warn(
        `Checkout OTP template failed to ${maskPhoneNumber(to)}: ${result.error}`,
      );
      throw new BadRequestException(
        result.error ||
          'WhatsApp OTP could not be sent. Please try again in a moment.',
      );
    }

    this.logger.log(
      `Checkout OTP accepted for ${maskPhoneNumber(to)} messageId=${result.messageId ?? 'unknown'}`,
    );
  }

  async sendOrderConfirmation(
    order: OrderNotificationPayload,
    forceRetry = false,
  ): Promise<void> {
    const templateName = this.getTemplateName('orderPlaced');
    await this.dispatchTemplate({
      order,
      eventType: WhatsAppEventType.ORDER_CONFIRMATION,
      templateName,
      parameters: [order.shippingFullName, order.orderNumber],
      forceRetry,
    });
  }

  async sendOrderStatusUpdate(
    order: OrderNotificationPayload,
    _oldStatus: OrderStatus,
    newStatus: OrderStatus,
  ): Promise<void> {
    const eventType = this.eventTypeForStatus(newStatus);
    if (!eventType) {
      return;
    }

    if (eventType === WhatsAppEventType.ORDER_CONFIRMED) {
      return this.sendOrderConfirmed(order);
    }
    if (eventType === WhatsAppEventType.ORDER_SHIPPED) {
      return this.sendOrderShipped(order);
    }
    if (eventType === WhatsAppEventType.ORDER_DELIVERED) {
      return this.sendOrderDelivered(order);
    }
    if (eventType === WhatsAppEventType.ORDER_CANCELLED) {
      return this.sendOrderCancelled(order);
    }
    if (eventType === WhatsAppEventType.ORDER_RETURNED) {
      return this.sendOrderReturned(order);
    }
  }

  async sendOrderConfirmed(
    order: OrderNotificationPayload,
    forceRetry = false,
  ): Promise<void> {
    const templateName = this.getTemplateName('orderConfirmed');
    await this.dispatchTemplate({
      order,
      eventType: WhatsAppEventType.ORDER_CONFIRMED,
      templateName,
      parameters: [
        order.shippingFullName,
        order.orderNumber,
        formatOrderTotal(order.shippingAmount),
        formatOrderTotal(order.total),
      ],
      forceRetry,
    });
  }

  async sendOrderShipped(
    order: OrderNotificationPayload,
    forceRetry = false,
  ): Promise<void> {
    const templateName = this.getTemplateName('shipment');
    const courier = order.courier?.trim() || order.deliveryMethodName;
    const trackingNumber = order.trackingNumber?.trim() || 'Not available';
    const trackingUrl = this.sanitizeTrackingUrl(order.trackingUrl);
    const trackingParam = trackingUrl
      ? `${trackingNumber} | ${trackingUrl}`
      : trackingNumber;

    await this.dispatchTemplate({
      order,
      eventType: WhatsAppEventType.ORDER_SHIPPED,
      templateName,
      parameters: [
        order.shippingFullName,
        order.orderNumber,
        courier,
        trackingParam,
      ],
      forceRetry,
    });
  }

  async sendOrderDelivered(
    order: OrderNotificationPayload,
    forceRetry = false,
  ): Promise<void> {
    const templateName = this.getTemplateName('delivered');
    await this.dispatchTemplate({
      order,
      eventType: WhatsAppEventType.ORDER_DELIVERED,
      templateName,
      parameters: [order.shippingFullName, order.orderNumber],
      forceRetry,
      includeUrlButton: false,
    });
  }

  async sendOrderCancelled(
    order: OrderNotificationPayload,
    forceRetry = false,
  ): Promise<void> {
    const templateName = this.getTemplateName('cancelled');
    await this.dispatchTemplate({
      order,
      eventType: WhatsAppEventType.ORDER_CANCELLED,
      templateName,
      parameters: [order.shippingFullName, order.orderNumber],
      forceRetry,
    });
  }

  async sendOrderReturned(
    order: OrderNotificationPayload,
    forceRetry = false,
  ): Promise<void> {
    const templateName = this.getTemplateName('returned');
    await this.dispatchTemplate({
      order,
      eventType: WhatsAppEventType.ORDER_RETURNED,
      templateName,
      parameters: [order.shippingFullName, order.orderNumber],
      forceRetry,
    });
  }

  async handleStatusChanged(event: OrderStatusChangedEvent): Promise<void> {
    const { order, oldStatus, newStatus } = event;

    if (oldStatus === newStatus) {
      if (newStatus === OrderStatus.SHIPPED) {
        await this.sendOrderShipped(order);
      }
      return;
    }

    await this.sendOrderStatusUpdate(order, oldStatus, newStatus);
  }

  async listNotifications(query: QueryWhatsAppNotificationsDto = {}) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const { items, total } = await this.repository.findPaginated({
      page,
      limit,
      status: query.status,
      eventType: query.eventType,
      orderId: query.orderId,
      search: query.search?.trim(),
    });

    return ApiResponse.paginated(
      items.map((item) => this.toNotificationResponse(item)),
      { page, limit, total },
      'WhatsApp notifications fetched successfully',
    );
  }

  async findNotification(id: string) {
    const notification = await this.repository.findById(id);
    if (!notification) {
      throw new NotFoundException('WhatsApp notification not found');
    }
    return ApiResponse.success(
      this.toNotificationResponse(notification),
      'WhatsApp notification fetched successfully',
    );
  }

  async retryFailedWhatsAppNotification(notificationId: string) {
    const existing = await this.repository.findById(notificationId);
    if (!existing) {
      throw new NotFoundException('WhatsApp notification not found');
    }

    if (this.isAcceptedDeliveryStatus(existing.status)) {
      return ApiResponse.success(
        this.toNotificationResponse(existing),
        'Notification was already sent',
      );
    }

    if (existing.attempts >= MAX_DISPATCH_ATTEMPTS + 5) {
      throw new BadRequestException(
        'Notification has reached the maximum retry limit',
      );
    }

    const order = await this.repository.findOrderPayload(existing.orderId);
    if (!order) {
      throw new NotFoundException('Order not found');
    }

    await this.replayNotification(existing, order);

    const updated = await this.repository.findById(notificationId);
    return ApiResponse.success(
      this.toNotificationResponse(updated ?? existing),
      updated && this.isAcceptedDeliveryStatus(updated.status)
        ? 'WhatsApp notification retried successfully'
        : 'WhatsApp notification retry failed',
    );
  }

  private async replayNotification(
    existing: WhatsAppNotification,
    order: OrderNotificationPayload,
  ): Promise<void> {
    switch (existing.eventType) {
      case WhatsAppEventType.ORDER_CONFIRMATION:
        await this.sendOrderConfirmation(order, true);
        return;
      case WhatsAppEventType.ORDER_SHIPPED:
        await this.sendOrderShipped(order, true);
        return;
      case WhatsAppEventType.ORDER_DELIVERED:
        await this.sendOrderDelivered(order, true);
        return;
      case WhatsAppEventType.ORDER_CANCELLED:
        await this.sendOrderCancelled(order, true);
        return;
      case WhatsAppEventType.ORDER_CONFIRMED:
        await this.sendOrderConfirmed(order, true);
        return;
      case WhatsAppEventType.ORDER_RETURNED:
        await this.sendOrderReturned(order, true);
        return;
      default:
        return;
    }
  }

  private async dispatchTemplate(params: {
    order: OrderNotificationPayload;
    eventType: WhatsAppEventType;
    templateName: string;
    parameters: Array<string | number>;
    existing?: WhatsAppNotification;
    forceRetry?: boolean;
    includeUrlButton?: boolean;
  }): Promise<void> {
    const { order, eventType, parameters, forceRetry } = params;
    let { templateName } = params;

    if (!this.isConfigured()) {
      this.logger.warn(
        `Skipping WhatsApp ${eventType} for order ${order.orderNumber || order.id}: API is not configured`,
      );
      return;
    }

    if (!templateName) {
      this.logger.warn(
        `Skipping WhatsApp ${eventType} for order ${order.orderNumber || order.id}: template name is not configured`,
      );
      return;
    }

    const phoneNumber = await this.resolvePhone(order);
    if (!phoneNumber) {
      this.logger.warn(
        `Skipping WhatsApp ${eventType} for order ${order.orderNumber || order.id}: no valid phone number`,
      );
      return;
    }

    const claimed = await this.claimNotification({
      order,
      eventType,
      templateName,
      phoneNumber,
      existing: params.existing,
      forceRetry,
    });

    if (!claimed) {
      return;
    }

    templateName = claimed.templateName;
    const language =
      this.configService.get<string>('whatsapp.templateLanguage') ?? 'en_US';

    try {
      const payload = this.metaClient.buildTemplateMessage(
        phoneNumber,
        templateName,
        language,
        parameters.map((value) => sanitizeTemplateParam(value)),
        params.includeUrlButton === false
          ? undefined
          : sanitizeTemplateParam(order.id),
      );
      const result = await this.metaClient.sendMessage(payload);

      if (result.success) {
        await this.repository.markSent(claimed.id, result.messageId);
        this.logger.log(
          `WhatsApp ${eventType} sent for order ${order.orderNumber || order.id} messageId=${result.messageId ?? 'unknown'}`,
        );
        return;
      }

      const error = sanitizeErrorMessage(
        result.error ?? 'WhatsApp send failed',
        this.getAccessToken(),
      );
      await this.repository.markFailed(claimed.id, error);
      this.logger.warn(
        `WhatsApp ${eventType} failed for order ${order.orderNumber || order.id}: ${error}`,
      );
    } catch (error) {
      const message = sanitizeErrorMessage(
        error instanceof Error ? error.message : 'WhatsApp send failed',
        this.getAccessToken(),
      );
      await this.repository.markFailed(claimed.id, message);
      this.logger.warn(
        `WhatsApp ${eventType} failed for order ${order.orderNumber || order.id}: ${message}`,
      );
    }
  }

  private async claimNotification(params: {
    order: OrderNotificationPayload;
    eventType: WhatsAppEventType;
    templateName: string;
    phoneNumber: string;
    existing?: WhatsAppNotification;
    forceRetry?: boolean;
  }): Promise<WhatsAppNotification | null> {
    const existing =
      params.existing ??
      (await this.repository.findByOrderAndEvent(
        params.order.id,
        params.eventType,
      ));

    if (!existing) {
      try {
        return await this.repository.createPending({
          orderId: params.order.id,
          customerId: params.order.userId,
          phoneNumber: params.phoneNumber,
          eventType: params.eventType,
          templateName: params.templateName,
        });
      } catch (error) {
        if (!this.repository.isUniqueConstraintError(error)) {
          throw error;
        }
        const raced = await this.repository.findByOrderAndEvent(
          params.order.id,
          params.eventType,
        );
        if (!raced || this.isAcceptedDeliveryStatus(raced.status)) {
          return null;
        }
        return this.claimExisting(raced, params.forceRetry);
      }
    }

    return this.claimExisting(existing, params.forceRetry);
  }

  private async claimExisting(
    existing: WhatsAppNotification,
    forceRetry?: boolean,
  ): Promise<WhatsAppNotification | null> {
    if (this.isAcceptedDeliveryStatus(existing.status)) {
      this.logger.log(
        `Skipping duplicate WhatsApp ${existing.eventType} for order ${existing.orderId}`,
      );
      return null;
    }

    if (
      existing.status === WhatsAppNotificationStatus.PENDING &&
      !this.isStalePending(existing) &&
      !forceRetry
    ) {
      this.logger.log(
        `Skipping in-flight WhatsApp ${existing.eventType} for order ${existing.orderId}`,
      );
      return null;
    }

    if (existing.attempts >= MAX_DISPATCH_ATTEMPTS && !forceRetry) {
      this.logger.warn(
        `Skipping WhatsApp ${existing.eventType} for order ${existing.orderId}: max attempts reached`,
      );
      return null;
    }

    return this.repository.markPendingRetry(existing.id);
  }

  private isStalePending(notification: WhatsAppNotification): boolean {
    const age = Date.now() - notification.updatedAt.getTime();
    return age >= STALE_PENDING_MS;
  }

  private isAcceptedDeliveryStatus(
    status: WhatsAppNotificationStatus,
  ): boolean {
    return (
      status === WhatsAppNotificationStatus.SENT ||
      status === WhatsAppNotificationStatus.DELIVERED ||
      status === WhatsAppNotificationStatus.READ
    );
  }

  private async resolvePhone(
    order: OrderNotificationPayload,
  ): Promise<string | null> {
    const candidates = [
      order.shippingPhone,
      order.guestPhone,
      order.billingPhone,
    ];

    for (const candidate of candidates) {
      const normalized = normalizePhoneNumber(candidate);
      if (normalized) {
        return normalized;
      }
    }

    if (order.userId) {
      const user = await this.repository.findUserPhone(order.userId);
      return normalizePhoneNumber(user?.phone);
    }

    return null;
  }

  private eventTypeForStatus(status: OrderStatus): WhatsAppEventType | null {
    switch (status) {
      case OrderStatus.CONFIRMED:
        return WhatsAppEventType.ORDER_CONFIRMED;
      case OrderStatus.SHIPPED:
        return WhatsAppEventType.ORDER_SHIPPED;
      case OrderStatus.DELIVERED:
        return WhatsAppEventType.ORDER_DELIVERED;
      case OrderStatus.CANCELLED:
        return WhatsAppEventType.ORDER_CANCELLED;
      case OrderStatus.RETURNED:
        return WhatsAppEventType.ORDER_RETURNED;
      default:
        return null;
    }
  }

  private sanitizeTrackingUrl(url: string | null | undefined): string | null {
    const value = url?.trim();
    if (!value) {
      return null;
    }
    if (!/^https?:\/\//i.test(value)) {
      return null;
    }
    return sanitizeTemplateParam(value);
  }

  isConfigured(): boolean {
    return Boolean(
      this.configService.get<string>('whatsapp.accessToken')?.trim() &&
      this.configService.get<string>('whatsapp.phoneNumberId')?.trim() &&
      this.configService.get<string>('whatsapp.businessAccountId')?.trim(),
    );
  }

  private getTemplateName(
    key:
      | 'orderPlaced'
      | 'orderConfirmed'
      | 'shipment'
      | 'delivered'
      | 'cancelled'
      | 'returned'
      | 'checkoutOtp',
  ): string {
    return (
      this.configService.get<string>(`whatsapp.templates.${key}`)?.trim() ?? ''
    );
  }

  private getAccessToken(): string | undefined {
    return this.configService.get<string>('whatsapp.accessToken');
  }

  private toNotificationResponse(
    notification: WhatsAppNotification | WhatsAppNotificationWithOrder,
  ) {
    const orderNumber =
      'order' in notification ? notification.order.orderNumber : null;

    return {
      id: notification.id,
      orderId: notification.orderId,
      orderNumber,
      customerId: notification.customerId,
      phoneNumber: notification.phoneNumber,
      eventType: notification.eventType,
      templateName: notification.templateName,
      status: notification.status,
      messageId: notification.messageId,
      errorMessage: notification.errorMessage,
      attempts: notification.attempts,
      sentAt: notification.sentAt,
      createdAt: notification.createdAt,
      updatedAt: notification.updatedAt,
    };
  }
}
