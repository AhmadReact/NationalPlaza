export const WHATSAPP_WEBHOOK_RECEIVED_EVENT = 'whatsapp.webhook.received';
export const WHATSAPP_INBOUND_MESSAGE_EVENT = 'whatsapp.message.inbound';

export type WhatsAppInboundMessageEventPayload = {
  messageId: string;
  conversationId: string;
  metaMessageId: string;
  phoneNumber: string;
  customerId: string | null;
  messageType: string;
  content: string | null;
  displayName: string | null;
};

export class WhatsAppWebhookReceivedEvent {
  constructor(public readonly payload: unknown) {}
}

export class WhatsAppInboundMessageEvent {
  constructor(public readonly message: WhatsAppInboundMessageEventPayload) {}
}
