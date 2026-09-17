import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import {
  ORDER_CREATED_EVENT,
  ORDER_STATUS_CHANGED_EVENT,
  OrderCreatedEvent,
  OrderStatusChangedEvent,
} from '../orders/events/order.events';
import { WhatsAppService } from './whatsapp.service';

@Injectable()
export class WhatsAppOrderListener {
  private readonly logger = new Logger(WhatsAppOrderListener.name);

  constructor(private readonly whatsAppService: WhatsAppService) {}

  @OnEvent(ORDER_CREATED_EVENT)
  async handleOrderCreated(event: OrderCreatedEvent): Promise<void> {
    try {
      await this.whatsAppService.sendOrderConfirmation(event.order);
    } catch (error) {
      this.logger.warn(
        `Order confirmation WhatsApp dispatch failed for ${event.order.orderNumber}: ${
          error instanceof Error ? error.message : 'unknown error'
        }`,
      );
    }

    try {
      await this.whatsAppService.sendAdminNewOrderAlerts(event.order);
    } catch (error) {
      this.logger.warn(
        `Admin new-order WhatsApp dispatch failed for ${event.order.orderNumber}: ${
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
      await this.whatsAppService.handleStatusChanged(event);
    } catch (error) {
      this.logger.warn(
        `Order status WhatsApp dispatch failed for ${event.order.orderNumber}: ${
          error instanceof Error ? error.message : 'unknown error'
        }`,
      );
    }
  }
}
