export type WhatsAppTextMessageRequest = {
  messaging_product: 'whatsapp';
  to: string;
  type: 'text';
  text: { body: string };
};

export type WhatsAppTemplateMessageRequest = {
  messaging_product: 'whatsapp';
  to: string;
  type: 'template';
  template: {
    name: string;
    language: { code: string };
    components?: Array<{
      type: 'body';
      parameters: Array<{ type: 'text'; text: string }>;
    }>;
  };
};

export type WhatsAppMessageRequest =
  WhatsAppTextMessageRequest | WhatsAppTemplateMessageRequest;

export type WhatsAppSendSuccess = {
  success: true;
  messageId: string;
};

export type WhatsAppSendFailure = {
  success: false;
  error: string;
  httpStatus?: number;
  retryable: boolean;
};

export type WhatsAppSendResult = WhatsAppSendSuccess | WhatsAppSendFailure;

export type WhatsAppHealthStatus = {
  configured: boolean;
  phoneNumberIdConfigured: boolean;
  businessAccountIdConfigured: boolean;
};

export const RETRYABLE_HTTP_STATUSES = new Set([
  408, 425, 429, 500, 502, 503, 504,
]);
