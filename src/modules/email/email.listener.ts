import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import {
  ORDER_CREATED_EVENT,
  ORDER_STATUS_CHANGED_EVENT,
  OrderCreatedEvent,
  OrderStatusChangedEvent,
} from '../orders/events/order.events';
import { EmailService } from './email.service';

@Injectable()
export class EmailOrderListener {
  private readonly logger = new Logger(EmailOrderListener.name);

  constructor(private readonly emailService: EmailService) {}

  @OnEvent(ORDER_CREATED_EVENT)
  async handleOrderCreated(event: OrderCreatedEvent): Promise<void> {
    try {
      await this.emailService.sendOrderConfirmation(event.order);
    } catch (error) {
      this.logger.warn(
        `Order confirmation email dispatch failed for ${event.order.orderNumber}: ${
          error instanceof Error ? error.message : 'unknown error'
        }`,
      );
    }
  }

  @OnEvent(ORDER_STATUS_CHANGED_EVENT)
  async handleOrderStatusChanged(
    event: OrderStatusChangedEvent,
  ): Promise<void> {
    try {
      await this.emailService.handleStatusChanged(event);
    } catch (error) {
      this.logger.warn(
        `Order status email dispatch failed for ${event.order.orderNumber}: ${
          error instanceof Error ? error.message : 'unknown error'
        }`,
      );
    }
  }
}
