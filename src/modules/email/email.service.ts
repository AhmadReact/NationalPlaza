import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  EmailNotification,
  EmailNotificationStatus,
  EmailNotificationType,
  OrderStatus,
} from '../../generated/prisma/client';
import { ApiResponse } from '../../common/response/api-response.helper';
import {
  OrderNotificationPayload,
  OrderStatusChangedEvent,
} from '../orders/events/order.events';
import {
  EmailHealthResponseDto,
  EmailTestMessageDto,
  QueryEmailNotificationsDto,
} from './dto/email.dto';
import {
  EMAIL_PROVIDER,
  EmailBrand,
  emailIdempotencyKey,
  isRetryableResendError,
  isValidEmail,
  OrderEmailContext,
  parseFromAddress,
  RESEND_CLIENT,
  ResendClient,
  SendEmailInput,
} from './email.types';
import {
  EmailNotificationRepository,
  EmailNotificationWithOrder,
} from './repositories/email-notification.repository';
import { renderOrderCancelledEmail } from './templates/order-cancelled.template';
import { renderOrderConfirmationEmail } from './templates/order-confirmation.template';
import { renderOrderDeliveredEmail } from './templates/order-delivered.template';
import { renderOrderShippedEmail } from './templates/order-shipped.template';
import { renderOrderStatusEmail } from './templates/order-status.template';
import { sanitizeErrorMessage } from './utils/sanitize';

const MAX_DISPATCH_ATTEMPTS = 5;
const STALE_PENDING_MS = 5 * 60 * 1000;

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);

  constructor(
    private readonly configService: ConfigService,
    private readonly repository: EmailNotificationRepository,
    @Optional()
    @Inject(RESEND_CLIENT)
    private readonly resend: ResendClient | null,
  ) {
    this.assertProductionConfig();
  }

  getHealth(): EmailHealthResponseDto {
    return {
      configured: this.isConfigured(),
      fromConfigured: Boolean(this.getFrom()?.trim()),
      replyToConfigured: Boolean(this.getReplyTo()?.trim()),
      frontendUrlConfigured: Boolean(this.getFrontendUrl()?.trim()),
    };
  }

  isConfigured(): boolean {
    return Boolean(this.getApiKey() && this.resend && this.getFrom()?.trim());
  }

  async sendOrderConfirmation(
    order: OrderNotificationPayload,
    forceRetry = false,
  ): Promise<void> {
    const context = await this.loadContext(order);
    if (!context) {
      return;
    }

    const rendered = renderOrderConfirmationEmail(
      context,
      this.getBrand(),
      this.orderUrl(context.id),
    );

    await this.dispatchRendered({
      context,
      type: EmailNotificationType.ORDER_CONFIRMATION,
      rendered,
      idempotencyKey: emailIdempotencyKey('ORDER_CONFIRMATION', context.id),
      forceRetry,
    });
  }

  async sendOrderStatusUpdate(
    order: OrderNotificationPayload,
    oldStatus: OrderStatus,
    newStatus: OrderStatus,
    forceRetry = false,
  ): Promise<void> {
    if (newStatus === OrderStatus.SHIPPED) {
      return this.sendOrderShipped(order, forceRetry);
    }
    if (newStatus === OrderStatus.DELIVERED) {
      return this.sendOrderDelivered(order, forceRetry);
    }
    if (newStatus === OrderStatus.CANCELLED) {
      return this.sendOrderCancelled(order, forceRetry);
    }

    const context = await this.loadContext(order);
    if (!context) {
      return;
    }

    const rendered = renderOrderStatusEmail(
      context,
      this.getBrand(),
      this.orderUrl(context.id),
      oldStatus,
    );

    await this.dispatchRendered({
      context,
      type: EmailNotificationType.ORDER_STATUS,
      rendered,
      idempotencyKey: emailIdempotencyKey(
        'ORDER_STATUS',
        context.id,
        newStatus,
      ),
      forceRetry,
    });
  }

  async sendOrderShipped(
    order: OrderNotificationPayload,
    forceRetry = false,
  ): Promise<void> {
    const context = await this.loadContext(order);
    if (!context) {
      return;
    }

    const rendered = renderOrderShippedEmail(
      context,
      this.getBrand(),
      this.orderUrl(context.id),
    );

    await this.dispatchRendered({
      context,
      type: EmailNotificationType.ORDER_SHIPPED,
      rendered,
      idempotencyKey: emailIdempotencyKey('ORDER_SHIPPED', context.id),
      forceRetry,
    });
  }

  async sendOrderDelivered(
    order: OrderNotificationPayload,
    forceRetry = false,
  ): Promise<void> {
    const context = await this.loadContext(order);
    if (!context) {
      return;
    }

    const rendered = renderOrderDeliveredEmail(
      context,
      this.getBrand(),
      this.orderUrl(context.id),
    );

    await this.dispatchRendered({
      context,
      type: EmailNotificationType.ORDER_DELIVERED,
      rendered,
      idempotencyKey: emailIdempotencyKey('ORDER_DELIVERED', context.id),
      forceRetry,
    });
  }

  async sendOrderCancelled(
    order: OrderNotificationPayload,
    forceRetry = false,
  ): Promise<void> {
    const context = await this.loadContext(order);
    if (!context) {
      return;
    }

    const rendered = renderOrderCancelledEmail(
      context,
      this.getBrand(),
      this.orderUrl(context.id),
    );

    await this.dispatchRendered({
      context,
      type: EmailNotificationType.ORDER_CANCELLED,
      rendered,
      idempotencyKey: emailIdempotencyKey('ORDER_CANCELLED', context.id),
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

  async sendEmail(input: SendEmailInput) {
    return this.dispatchEmail(input);
  }

  async sendTestEmail(dto: EmailTestMessageDto) {
    if (!this.isConfigured()) {
      throw new BadRequestException(
        'Resend is not configured. Set RESEND_API_KEY and EMAIL_FROM.',
      );
    }

    const to = dto.to.trim();
    if (!isValidEmail(to)) {
      throw new BadRequestException('Invalid recipient email');
    }

    const type = dto.type ?? EmailNotificationType.ORDER_CONFIRMATION;
    const sample = this.sampleContext(to);
    const brand = this.getBrand();
    const orderUrl = this.orderUrl(sample.id);
    const rendered = this.renderByType(type, sample, brand, orderUrl);
    const idempotencyKey = `email-test-${type}-${Date.now()}`;

    const result = await this.dispatchEmail({
      type,
      to,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
      idempotencyKey,
    });

    if (!result.success) {
      throw new BadRequestException(
        result.error || 'Test email could not be sent',
      );
    }

    return ApiResponse.success(
      {
        to,
        type,
        subject: rendered.subject,
        provider: EMAIL_PROVIDER,
        providerMessageId: result.providerMessageId ?? null,
        status: 'SENT',
      },
      'Test email sent successfully',
    );
  }

  async listNotifications(query: QueryEmailNotificationsDto = {}) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const { items, total } = await this.repository.findPaginated({
      page,
      limit,
      status: query.status,
      type: query.type,
      orderId: query.orderId,
      search: query.search?.trim(),
    });

    return ApiResponse.paginated(
      items.map((item) => this.toNotificationResponse(item)),
      { page, limit, total },
      'Email notifications fetched successfully',
    );
  }

  async findNotification(id: string) {
    const notification = await this.repository.findById(id);
    if (!notification) {
      throw new NotFoundException('Email notification not found');
    }
    return ApiResponse.success(
      this.toNotificationResponse(notification),
      'Email notification fetched successfully',
    );
  }

  async retryFailedEmailNotification(notificationId: string) {
    const existing = await this.repository.findById(notificationId);
    if (!existing) {
      throw new NotFoundException('Email notification not found');
    }

    if (existing.status === EmailNotificationStatus.SENT) {
      return ApiResponse.success(
        this.toNotificationResponse(existing),
        'Notification was already sent',
      );
    }

    if (!existing.orderId) {
      throw new BadRequestException(
        'Only order emails can be retried from this endpoint',
      );
    }

    const order = await this.repository.findOrderEmailContext(existing.orderId);
    if (!order) {
      throw new NotFoundException('Order not found');
    }

    const payload: OrderNotificationPayload = {
      id: order.id,
      orderNumber: order.orderNumber,
      status: order.status,
      total: order.total,
      shippingAmount: order.shippingAmount,
      createdAt: order.createdAt,
      userId: order.userId,
      guestPhone: order.shippingAddress.phone,
      shippingFullName: order.customerName,
      shippingPhone: order.shippingAddress.phone,
      billingPhone: null,
      deliveryMethodName: order.deliveryMethodName,
      courier: order.courier,
      trackingNumber: order.trackingNumber,
      trackingUrl: order.trackingUrl,
    };

    await this.replayNotification(existing, payload);

    const updated = await this.repository.findById(notificationId);
    return ApiResponse.success(
      this.toNotificationResponse(updated ?? existing),
      updated?.status === EmailNotificationStatus.SENT
        ? 'Email notification retried successfully'
        : 'Email notification retry failed',
    );
  }

  private async replayNotification(
    existing: EmailNotification,
    order: OrderNotificationPayload,
  ): Promise<void> {
    switch (existing.type) {
      case EmailNotificationType.ORDER_CONFIRMATION:
        await this.sendOrderConfirmation(order, true);
        return;
      case EmailNotificationType.ORDER_SHIPPED:
        await this.sendOrderShipped(order, true);
        return;
      case EmailNotificationType.ORDER_DELIVERED:
        await this.sendOrderDelivered(order, true);
        return;
      case EmailNotificationType.ORDER_CANCELLED:
        await this.sendOrderCancelled(order, true);
        return;
      default:
        await this.sendOrderStatusUpdate(
          order,
          OrderStatus.PENDING,
          order.status,
          true,
        );
    }
  }

  private async dispatchRendered(params: {
    context: OrderEmailContext;
    type: EmailNotificationType;
    rendered: { subject: string; html: string; text: string };
    idempotencyKey: string;
    forceRetry?: boolean;
  }): Promise<void> {
    const recipient = params.context.customerEmail;
    if (!isValidEmail(recipient)) {
      this.logger.warn(
        `Skipping ${params.type} for order ${params.context.orderNumber}: no valid email`,
      );
      return;
    }

    await this.dispatchEmail({
      type: params.type,
      to: recipient,
      subject: params.rendered.subject,
      html: params.rendered.html,
      text: params.rendered.text,
      idempotencyKey: params.idempotencyKey,
      orderId: params.context.id,
      customerId: params.context.userId,
      forceRetry: params.forceRetry,
    });
  }

  private async dispatchEmail(
    input: SendEmailInput & { forceRetry?: boolean },
  ) {
    if (!this.isConfigured()) {
      this.logger.warn(
        `Skipping ${input.type} email: Resend is not configured`,
      );
      return {
        success: false,
        skipped: true,
        error: 'Resend is not configured',
      };
    }

    const claimed = await this.claimNotification(input);
    if (!claimed) {
      return { success: true, duplicate: true };
    }

    try {
      const replyTo = this.getReplyTo();
      const result = await this.resend!.emails.send(
        {
          from: this.getFrom(),
          to: input.to,
          subject: input.subject,
          html: input.html,
          text: input.text,
          ...(replyTo ? { replyTo } : {}),
          tags: [{ name: 'type', value: input.type.toLowerCase() }],
        },
        { idempotencyKey: input.idempotencyKey },
      );

      if (result.error) {
        const error = sanitizeErrorMessage(
          result.error.message || 'Resend send failed',
          this.getApiKey(),
        );
        await this.repository.markFailed(claimed.id, error);
        this.logger.warn(
          JSON.stringify({
            event: 'ORDER_EMAIL_FAILED',
            type: input.type,
            orderId: input.orderId ?? null,
            recipient: input.to,
            provider: EMAIL_PROVIDER,
            retryable: isRetryableResendError(
              result.error.statusCode,
              result.error.name,
            ),
            error,
          }),
        );
        return {
          success: false,
          error,
          retryable: isRetryableResendError(
            result.error.statusCode,
            result.error.name,
          ),
        };
      }

      const providerMessageId = result.data?.id ?? null;
      await this.repository.markSent(
        claimed.id,
        providerMessageId ?? undefined,
      );
      this.logger.log(
        JSON.stringify({
          event: 'ORDER_EMAIL_SENT',
          type: input.type,
          orderId: input.orderId ?? null,
          recipient: input.to,
          provider: EMAIL_PROVIDER,
          providerMessageId,
        }),
      );
      return { success: true, providerMessageId };
    } catch (error) {
      const message = sanitizeErrorMessage(
        error instanceof Error ? error.message : 'Resend send failed',
        this.getApiKey(),
      );
      await this.repository.markFailed(claimed.id, message);
      this.logger.warn(
        JSON.stringify({
          event: 'ORDER_EMAIL_FAILED',
          type: input.type,
          orderId: input.orderId ?? null,
          recipient: input.to,
          provider: EMAIL_PROVIDER,
          error: message,
        }),
      );
      return { success: false, error: message, retryable: true };
    }
  }

  private async claimNotification(
    input: SendEmailInput & { forceRetry?: boolean },
  ): Promise<EmailNotification | null> {
    const existing = await this.repository.findByIdempotencyKey(
      input.idempotencyKey,
    );

    if (!existing) {
      try {
        return await this.repository.createPending({
          idempotencyKey: input.idempotencyKey,
          orderId: input.orderId,
          customerId: input.customerId,
          recipient: input.to,
          type: input.type,
          subject: input.subject,
        });
      } catch (error) {
        if (!this.repository.isUniqueConstraintError(error)) {
          throw error;
        }
        const raced = await this.repository.findByIdempotencyKey(
          input.idempotencyKey,
        );
        if (!raced || raced.status === EmailNotificationStatus.SENT) {
          this.logger.log(
            JSON.stringify({
              event: 'ORDER_EMAIL_SKIPPED_DUPLICATE',
              type: input.type,
              orderId: input.orderId ?? null,
              recipient: input.to,
              provider: EMAIL_PROVIDER,
            }),
          );
          return null;
        }
        return this.claimExisting(raced, input.forceRetry);
      }
    }

    return this.claimExisting(existing, input.forceRetry);
  }

  private async claimExisting(
    existing: EmailNotification,
    forceRetry?: boolean,
  ): Promise<EmailNotification | null> {
    if (existing.status === EmailNotificationStatus.SENT) {
      this.logger.log(
        JSON.stringify({
          event: 'ORDER_EMAIL_SKIPPED_DUPLICATE',
          type: existing.type,
          orderId: existing.orderId,
          recipient: existing.recipient,
          provider: EMAIL_PROVIDER,
        }),
      );
      return null;
    }

    if (
      existing.status === EmailNotificationStatus.PENDING &&
      !this.isStalePending(existing) &&
      !forceRetry
    ) {
      this.logger.log(
        `Skipping in-flight email ${existing.type} for ${existing.idempotencyKey}`,
      );
      return null;
    }

    if (existing.attempts >= MAX_DISPATCH_ATTEMPTS && !forceRetry) {
      this.logger.warn(
        `Skipping email ${existing.type} for ${existing.idempotencyKey}: max attempts reached`,
      );
      return null;
    }

    return this.repository.markPendingRetry(existing.id);
  }

  private isStalePending(notification: EmailNotification): boolean {
    const age = Date.now() - notification.updatedAt.getTime();
    return age >= STALE_PENDING_MS;
  }

  private async loadContext(
    order: OrderNotificationPayload,
  ): Promise<OrderEmailContext | null> {
    const context = await this.repository.findOrderEmailContext(order.id);
    if (!context) {
      this.logger.warn(
        `Skipping order email: order ${order.orderNumber || order.id} was not found`,
      );
      return null;
    }
    return context;
  }

  private renderByType(
    type: EmailNotificationType,
    context: OrderEmailContext,
    brand: EmailBrand,
    orderUrl: string,
  ) {
    switch (type) {
      case EmailNotificationType.ORDER_SHIPPED:
        return renderOrderShippedEmail(context, brand, orderUrl);
      case EmailNotificationType.ORDER_DELIVERED:
        return renderOrderDeliveredEmail(context, brand, orderUrl);
      case EmailNotificationType.ORDER_CANCELLED:
        return renderOrderCancelledEmail(context, brand, orderUrl);
      case EmailNotificationType.ORDER_STATUS:
        return renderOrderStatusEmail(context, brand, orderUrl);
      default:
        return renderOrderConfirmationEmail(context, brand, orderUrl);
    }
  }

  private sampleContext(recipient: string): OrderEmailContext {
    return {
      id: '00000000-0000-0000-0000-000000000000',
      orderNumber: 'NE-TEST',
      status: OrderStatus.PENDING,
      createdAt: new Date(),
      updatedAt: new Date(),
      userId: null,
      customerName: 'Ahmad',
      customerEmail: recipient,
      items: [
        {
          productName: 'Samsung Galaxy S24',
          quantity: 1,
          unitPrice: '150000',
          lineTotal: '150000',
        },
      ],
      subtotal: '150000',
      shippingAmount: '300',
      discountAmount: '0',
      taxAmount: '0',
      total: '150300',
      shippingAddress: {
        name: 'Ahmad',
        line1: '123 Test Street',
        line2: null,
        city: 'Lahore',
        province: 'Punjab',
        postalCode: '54000',
        country: 'Pakistan',
        phone: '+92 300 0000000',
      },
      paymentMethod: 'Not specified',
      deliveryMethodName: 'Standard Delivery',
      courier: 'Leopards',
      trackingNumber: 'TEST-TRACK-1',
      trackingUrl: 'https://example.com/track/TEST-TRACK-1',
      notes: 'Test email from admin',
      cancellationReason: 'Customer requested cancellation',
    };
  }

  private orderUrl(orderId: string): string {
    return `${this.getFrontendUrl()}/orders/${orderId}`;
  }

  private getBrand(): EmailBrand {
    const from = this.getFrom();
    const parsed = parseFromAddress(from);
    const configured = this.configService.get<EmailBrand>('email.brand');
    const replyTo = this.getReplyTo();

    return {
      name: configured?.name || parsed.name || 'National Electronics',
      supportEmail: replyTo || parsed.email,
      supportPhone: configured?.supportPhone ?? '',
      country: configured?.country ?? 'Pakistan',
      primaryColor: configured?.primaryColor ?? '#1B365D',
      accentColor: configured?.accentColor ?? '#0F766E',
      backgroundColor: configured?.backgroundColor ?? '#F4F6F8',
      surfaceColor: configured?.surfaceColor ?? '#FFFFFF',
      textColor: configured?.textColor ?? '#1F2937',
      mutedColor: configured?.mutedColor ?? '#6B7280',
      borderColor: configured?.borderColor ?? '#E5E7EB',
    };
  }

  private getFrom(): string {
    return this.configService.get<string>('email.from')?.trim() ?? '';
  }

  private getReplyTo(): string | undefined {
    return this.configService.get<string>('email.replyTo')?.trim() || undefined;
  }

  private getFrontendUrl(): string {
    return (
      this.configService.get<string>('email.frontendUrl')?.trim() ||
      'http://localhost:3001'
    );
  }

  private getApiKey(): string | undefined {
    return this.configService.get<string>('email.resendApiKey')?.trim();
  }

  private assertProductionConfig(): void {
    const nodeEnv = this.configService.get<string>('nodeEnv') ?? 'development';
    if (nodeEnv !== 'production') {
      if (!this.getApiKey()) {
        this.logger.warn(
          'RESEND_API_KEY is not set — transactional emails will be skipped',
        );
      }
      return;
    }

    if (!this.getApiKey()) {
      throw new Error(
        'RESEND_API_KEY is required in production. Set it in the host environment (e.g. Railway).',
      );
    }
    if (!this.getFrom()) {
      throw new Error(
        'EMAIL_FROM is required in production. Example: National Electronics <orders@yourdomain.com>',
      );
    }
  }

  private toNotificationResponse(
    notification: EmailNotification | EmailNotificationWithOrder,
  ) {
    const orderNumber =
      'order' in notification
        ? (notification.order?.orderNumber ?? null)
        : null;

    return {
      id: notification.id,
      orderId: notification.orderId,
      orderNumber,
      customerId: notification.customerId,
      recipient: notification.recipient,
      type: notification.type,
      subject: notification.subject,
      provider: notification.provider,
      providerMessageId: notification.providerMessageId,
      status: notification.status,
      errorMessage: notification.errorMessage,
      attempts: notification.attempts,
      sentAt: notification.sentAt,
      createdAt: notification.createdAt,
      updatedAt: notification.updatedAt,
    };
  }
}
