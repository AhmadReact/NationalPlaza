import {
  ForbiddenException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { timingSafeEqual } from 'crypto';
import {
  WhatsAppMessageStatus,
  WhatsAppMessageType,
  WhatsAppNotificationStatus,
} from '../../generated/prisma/client';
import {
  WhatsAppInboundMessageEvent,
  WhatsAppInboundMessageEventPayload,
  WHATSAPP_INBOUND_MESSAGE_EVENT,
} from './events/whatsapp.events';
import { WhatsAppWebhookRepository } from './repositories/whatsapp-webhook.repository';
import {
  WhatsAppWebhookContact,
  WhatsAppWebhookMessage,
  WhatsAppWebhookPayload,
  WhatsAppWebhookStatus,
  WhatsAppWebhookValue,
} from './types/whatsapp-webhook.types';
import {
  maskPhoneNumber,
  normalizePhoneNumber,
} from './utils/phone.util';
import { sanitizeErrorMessage } from './utils/sanitize.util';

const SUPPORTED_MESSAGE_TYPES = new Set([
  'text',
  'image',
  'document',
  'audio',
  'video',
  'interactive',
  'button',
  'location',
  'contacts',
]);

@Injectable()
export class WhatsAppWebhookService {
  private readonly logger = new Logger(WhatsAppWebhookService.name);

  constructor(
    private readonly configService: ConfigService,
    private readonly repository: WhatsAppWebhookRepository,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  /**
   * Meta webhook subscription verification (GET).
   * Returns the challenge as plain text when the verify token matches.
   */
  verifySubscription(params: {
    mode?: string;
    token?: string;
    challenge?: string;
  }): string {
    const expected = this.configService
      .get<string>('whatsapp.webhookVerifyToken')
      ?.trim();

    if (!expected) {
      this.logger.warn(
        'WhatsApp webhook verification failed: WHATSAPP_WEBHOOK_VERIFY_TOKEN is not configured',
      );
      throw new ForbiddenException('Webhook verification failed');
    }

    const mode = params.mode?.trim();
    const token = params.token ?? '';
    const challenge = params.challenge;

    if (
      mode === 'subscribe' &&
      challenge &&
      this.tokensMatch(token, expected)
    ) {
      this.logger.log('WhatsApp webhook verification succeeded');
      return challenge;
    }

    this.logger.warn('WhatsApp webhook verification failed: invalid mode or token');
    throw new ForbiddenException('Webhook verification failed');
  }

  /**
   * Persist inbound messages / status updates, then emit events for async
   * consumers (e.g. future AI Sales Bot). Designed to finish quickly.
   */
  async processWebhook(rawPayload: unknown): Promise<{ ok: true }> {
    const payload = this.asWebhookPayload(rawPayload);

    if (!payload || payload.object !== 'whatsapp_business_account') {
      this.logger.debug('Ignoring non-WhatsApp webhook object');
      return { ok: true };
    }

    for (const entry of payload.entry ?? []) {
      const wabaId = entry.id ?? null;

      for (const change of entry.changes ?? []) {
        if (change.field && change.field !== 'messages') {
          this.logger.debug(
            `Ignoring WhatsApp webhook change field=${change.field}`,
          );
          continue;
        }

        const value = change.value;
        if (!value) {
          continue;
        }

        await this.processValue(value, wabaId);
      }
    }

    return { ok: true };
  }

  private async processValue(
    value: WhatsAppWebhookValue,
    wabaId: string | null,
  ): Promise<void> {
    const phoneNumberId = value.metadata?.phone_number_id ?? null;
    const contacts = value.contacts ?? [];

    if (Array.isArray(value.messages)) {
      for (const message of value.messages) {
        await this.processInboundMessage(message, contacts, {
          phoneNumberId,
          wabaId,
        });
      }
    }

    if (Array.isArray(value.statuses)) {
      for (const status of value.statuses) {
        await this.processStatusUpdate(status);
      }
    }

    if (
      !value.messages?.length &&
      !value.statuses?.length
    ) {
      this.logger.debug(
        'WhatsApp webhook value contained neither messages nor statuses',
      );
    }
  }

  private async processInboundMessage(
    message: WhatsAppWebhookMessage,
    contacts: WhatsAppWebhookContact[],
    meta: { phoneNumberId: string | null; wabaId: string | null },
  ): Promise<void> {
    const metaMessageId = message.id?.trim();
    if (!metaMessageId) {
      this.logger.warn('Skipping inbound WhatsApp message without id');
      return;
    }

    const existing = await this.repository.findMessageByMetaId(metaMessageId);
    if (existing) {
      this.logger.debug(
        `Duplicate inbound WhatsApp message ignored metaMessageId=${metaMessageId}`,
      );
      return;
    }

    const normalizedFrom = normalizePhoneNumber(message.from);
    if (!normalizedFrom) {
      this.logger.warn(
        `Skipping inbound WhatsApp message with invalid from=${message.from ?? 'missing'}`,
      );
      return;
    }

    const contact =
      contacts.find((c) => normalizePhoneNumber(c.wa_id) === normalizedFrom) ??
      contacts[0];
    const displayName = contact?.profile?.name?.trim() || null;

    const customerId =
      await this.repository.findCustomerIdByPhone(normalizedFrom);

    const conversation = await this.repository.findOrCreateConversation({
      phoneNumber: normalizedFrom,
      displayName,
      customerId,
    });

    const rawType = (message.type ?? 'unknown').toLowerCase();
    const messageType = this.mapMessageType(rawType);
    const { content, metadata } = this.extractMessageContent(message, rawType);

    if (!SUPPORTED_MESSAGE_TYPES.has(rawType)) {
      this.logger.log(
        `Stored unsupported WhatsApp message type=${rawType} from=${maskPhoneNumber(normalizedFrom)}`,
      );
    }

    const created = await this.repository.createInboundMessageIfNew({
      conversationId: conversation.id,
      metaMessageId,
      messageType,
      content,
      phoneNumber: normalizedFrom,
      metadata: {
        ...metadata,
        phoneNumberId: meta.phoneNumberId,
        wabaId: meta.wabaId,
        displayName,
      },
      waTimestamp: this.parseWaTimestamp(message.timestamp),
    });

    if (!created) {
      this.logger.debug(
        `Duplicate inbound WhatsApp message ignored after race metaMessageId=${metaMessageId}`,
      );
      return;
    }

    this.logger.log(
      `Inbound WhatsApp ${messageType} stored from=${maskPhoneNumber(normalizedFrom)} conversationId=${conversation.id}`,
    );

    const eventPayload: WhatsAppInboundMessageEventPayload = {
      messageId: created.id,
      conversationId: conversation.id,
      metaMessageId: created.metaMessageId,
      phoneNumber: normalizedFrom,
      customerId: conversation.customerId,
      messageType: created.messageType,
      content: created.content,
      displayName,
    };

    // Fire-and-forget for future AI Sales Bot (and other listeners).
    this.eventEmitter.emit(
      WHATSAPP_INBOUND_MESSAGE_EVENT,
      new WhatsAppInboundMessageEvent(eventPayload),
    );
  }

  private async processStatusUpdate(
    statusEvent: WhatsAppWebhookStatus,
  ): Promise<void> {
    const metaMessageId = statusEvent.id?.trim();
    if (!metaMessageId) {
      this.logger.warn('Skipping WhatsApp status event without message id');
      return;
    }

    const mapped = this.mapStatus(statusEvent.status);
    if (!mapped) {
      this.logger.debug(
        `Ignoring unrecognized WhatsApp status=${statusEvent.status ?? 'unknown'}`,
      );
      return;
    }

    const error = this.extractStatusError(statusEvent);
    const waTimestamp = this.parseWaTimestamp(statusEvent.timestamp);

    await this.repository.applyOutboundMessageStatus({
      metaMessageId,
      status: mapped.messageStatus,
      errorCode: error.code,
      errorMessage: error.message,
      waTimestamp,
    });

    const notification = await this.repository.applyNotificationStatusByMessageId(
      {
        messageId: metaMessageId,
        status: mapped.notificationStatus,
        errorMessage: error.message,
      },
    );

    if (notification) {
      this.logger.log(
        `WhatsApp notification ${notification.id} status → ${mapped.notificationStatus} messageId=${metaMessageId}`,
      );
    } else {
      this.logger.debug(
        `WhatsApp status ${mapped.messageStatus} for messageId=${metaMessageId} (no matching notification)`,
      );
    }
  }

  private mapMessageType(rawType: string): WhatsAppMessageType {
    switch (rawType) {
      case 'text':
        return WhatsAppMessageType.TEXT;
      case 'image':
        return WhatsAppMessageType.IMAGE;
      case 'document':
        return WhatsAppMessageType.DOCUMENT;
      case 'audio':
        return WhatsAppMessageType.AUDIO;
      case 'video':
        return WhatsAppMessageType.VIDEO;
      case 'interactive':
        return WhatsAppMessageType.INTERACTIVE;
      case 'button':
        return WhatsAppMessageType.BUTTON;
      case 'location':
        return WhatsAppMessageType.LOCATION;
      case 'contacts':
        return WhatsAppMessageType.CONTACTS;
      default:
        return WhatsAppMessageType.UNKNOWN;
    }
  }

  private extractMessageContent(
    message: WhatsAppWebhookMessage,
    rawType: string,
  ): { content: string | null; metadata: Record<string, unknown> } {
    switch (rawType) {
      case 'text':
        return {
          content: message.text?.body?.trim() || null,
          metadata: { type: 'text' },
        };
      case 'image':
        return {
          content: message.image?.caption?.trim() || null,
          metadata: {
            type: 'image',
            mediaId: message.image?.id ?? null,
            mimeType: message.image?.mime_type ?? null,
          },
        };
      case 'document':
        return {
          content: message.document?.caption?.trim() || null,
          metadata: {
            type: 'document',
            mediaId: message.document?.id ?? null,
            mimeType: message.document?.mime_type ?? null,
            filename: message.document?.filename ?? null,
          },
        };
      case 'audio':
        return {
          content: null,
          metadata: {
            type: 'audio',
            mediaId: message.audio?.id ?? null,
            mimeType: message.audio?.mime_type ?? null,
          },
        };
      case 'video':
        return {
          content: message.video?.caption?.trim() || null,
          metadata: {
            type: 'video',
            mediaId: message.video?.id ?? null,
            mimeType: message.video?.mime_type ?? null,
          },
        };
      case 'interactive': {
        const reply =
          message.interactive?.button_reply ??
          message.interactive?.list_reply;
        return {
          content: reply?.title?.trim() || null,
          metadata: {
            type: 'interactive',
            interactiveType: message.interactive?.type ?? null,
            replyId: reply && 'id' in reply ? reply.id ?? null : null,
          },
        };
      }
      case 'button':
        return {
          content: message.button?.text?.trim() || null,
          metadata: {
            type: 'button',
            payload: message.button?.payload ?? null,
          },
        };
      case 'location':
        return {
          content: message.location?.name?.trim() || null,
          metadata: {
            type: 'location',
            latitude: message.location?.latitude ?? null,
            longitude: message.location?.longitude ?? null,
            address: message.location?.address ?? null,
          },
        };
      case 'contacts':
        return {
          content: null,
          metadata: {
            type: 'contacts',
            count: Array.isArray(message.contacts)
              ? message.contacts.length
              : 0,
          },
        };
      default:
        return {
          content: null,
          metadata: { type: rawType || 'unknown' },
        };
    }
  }

  private mapStatus(rawStatus: string | undefined): {
    messageStatus: WhatsAppMessageStatus;
    notificationStatus: WhatsAppNotificationStatus;
  } | null {
    switch ((rawStatus ?? '').toLowerCase()) {
      case 'sent':
        return {
          messageStatus: WhatsAppMessageStatus.SENT,
          notificationStatus: WhatsAppNotificationStatus.SENT,
        };
      case 'delivered':
        return {
          messageStatus: WhatsAppMessageStatus.DELIVERED,
          notificationStatus: WhatsAppNotificationStatus.DELIVERED,
        };
      case 'read':
        return {
          messageStatus: WhatsAppMessageStatus.READ,
          notificationStatus: WhatsAppNotificationStatus.READ,
        };
      case 'failed':
        return {
          messageStatus: WhatsAppMessageStatus.FAILED,
          notificationStatus: WhatsAppNotificationStatus.FAILED,
        };
      default:
        return null;
    }
  }

  private extractStatusError(statusEvent: WhatsAppWebhookStatus): {
    code: string | null;
    message: string | null;
  } {
    const first = statusEvent.errors?.[0];
    if (!first) {
      return { code: null, message: null };
    }

    const accessToken = this.configService.get<string>('whatsapp.accessToken');
    const raw =
      first.error_data?.details ||
      first.message ||
      first.title ||
      'WhatsApp delivery failed';

    return {
      code: first.code != null ? String(first.code) : null,
      message: sanitizeErrorMessage(raw, accessToken),
    };
  }

  private parseWaTimestamp(value?: string): Date | null {
    if (!value) {
      return null;
    }
    const seconds = Number(value);
    if (!Number.isFinite(seconds) || seconds <= 0) {
      return null;
    }
    return new Date(seconds * 1000);
  }

  private asWebhookPayload(raw: unknown): WhatsAppWebhookPayload | null {
    if (!raw || typeof raw !== 'object') {
      return null;
    }
    return raw as WhatsAppWebhookPayload;
  }

  private tokensMatch(provided: string, expected: string): boolean {
    const a = Buffer.from(provided);
    const b = Buffer.from(expected);
    if (a.length !== b.length) {
      return false;
    }
    try {
      return timingSafeEqual(a, b);
    } catch {
      return false;
    }
  }
}
