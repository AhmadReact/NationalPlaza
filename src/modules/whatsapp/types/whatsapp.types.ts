export type WhatsAppTextMessageRequest = {
  messaging_product: 'whatsapp';
  recipient_type: 'individual';
  to: string;
  type: 'text';
  text: { preview_url: false; body: string };
};

export type WhatsAppTemplateParameter = {
  type: 'text';
  text: string;
};

export type WhatsAppTemplateBodyComponent = {
  type: 'body';
  parameters: WhatsAppTemplateParameter[];
};

export type WhatsAppTemplateButtonComponent = {
  type: 'button';
  sub_type: 'url';
  index: '0';
  parameters: WhatsAppTemplateParameter[];
};

export type WhatsAppTemplateComponent =
  | WhatsAppTemplateBodyComponent
  | WhatsAppTemplateButtonComponent;

export type WhatsAppTemplateMessageRequest = {
  messaging_product: 'whatsapp';
  recipient_type: 'individual';
  to: string;
  type: 'template';
  template: {
    name: string;
    language: { code: string };
    components?: WhatsAppTemplateComponent[];
  };
};

export type WhatsAppMessageRequest =
  WhatsAppTextMessageRequest | WhatsAppTemplateMessageRequest;

export type WhatsAppApiSuccess = {
  messaging_product?: string;
  contacts?: Array<{ input?: string; wa_id?: string }>;
  messages?: Array<{ id?: string; message_status?: string }>;
};

export type WhatsAppApiErrorBody = {
  error?: {
    message?: string;
    type?: string;
    code?: number;
    error_subcode?: number;
    fbtrace_id?: string;
  };
};

export type WhatsAppSendResult = {
  success: boolean;
  messageId?: string;
  waId?: string;
  messageStatus?: string;
  error?: string;
  statusCode?: number;
  retryable: boolean;
};

export const RETRYABLE_HTTP_STATUS = new Set([
  408, 425, 429, 500, 502, 503, 504,
]);
