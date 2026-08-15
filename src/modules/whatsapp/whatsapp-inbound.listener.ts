import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import {
  WhatsAppInboundMessageEvent,
  WHATSAPP_INBOUND_MESSAGE_EVENT,
} from './events/whatsapp.events';
import { maskPhoneNumber } from './utils/phone.util';

/**
 * Placeholder listener for the future AI Sales Bot.
 * Keeps inbound processing off the Meta HTTP request path.
 */
@Injectable()
export class WhatsAppInboundListener {
  private readonly logger = new Logger(WhatsAppInboundListener.name);

  @OnEvent(WHATSAPP_INBOUND_MESSAGE_EVENT)
  handleInboundMessage(event: WhatsAppInboundMessageEvent): void {
    const { message } = event;
    this.logger.debug(
      `Inbound WhatsApp ready for AI bot phone=${maskPhoneNumber(message.phoneNumber)} type=${message.messageType} conversationId=${message.conversationId}`,
    );
  }
}
