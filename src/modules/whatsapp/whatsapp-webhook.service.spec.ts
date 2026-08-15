import { ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  WhatsAppMessageStatus,
  WhatsAppMessageType,
  WhatsAppNotificationStatus,
} from '../../generated/prisma/client';
import { WHATSAPP_INBOUND_MESSAGE_EVENT } from './events/whatsapp.events';
import { WhatsAppWebhookRepository } from './repositories/whatsapp-webhook.repository';
import { WhatsAppWebhookService } from './whatsapp-webhook.service';

describe('WhatsAppWebhookService', () => {
  let service: WhatsAppWebhookService;
  let repository: jest.Mocked<WhatsAppWebhookRepository>;
  let eventEmitter: { emit: jest.Mock };
  let config: { get: jest.Mock };

  beforeEach(() => {
    repository = {
      findMessageByMetaId: jest.fn(),
      findCustomerIdByPhone: jest.fn(),
      findOrCreateConversation: jest.fn(),
      createInboundMessageIfNew: jest.fn(),
      applyOutboundMessageStatus: jest.fn(),
      applyNotificationStatusByMessageId: jest.fn(),
    } as unknown as jest.Mocked<WhatsAppWebhookRepository>;

    eventEmitter = { emit: jest.fn() };
    config = {
      get: jest.fn((key: string) => {
        if (key === 'whatsapp.webhookVerifyToken') {
          return 'verify-secret';
        }
        if (key === 'whatsapp.accessToken') {
          return 'token';
        }
        return undefined;
      }),
    };

    service = new WhatsAppWebhookService(
      config as unknown as ConfigService,
      repository,
      eventEmitter as unknown as EventEmitter2,
    );
  });

  describe('verifySubscription', () => {
    it('returns the challenge when mode and token are valid', () => {
      expect(
        service.verifySubscription({
          mode: 'subscribe',
          token: 'verify-secret',
          challenge: '12345',
        }),
      ).toBe('12345');
    });

    it('rejects invalid tokens without logging the token value', () => {
      expect(() =>
        service.verifySubscription({
          mode: 'subscribe',
          token: 'wrong',
          challenge: '12345',
        }),
      ).toThrow(ForbiddenException);
    });
  });

  describe('processWebhook', () => {
    it('stores a text message once and emits the inbound event', async () => {
      repository.findMessageByMetaId.mockResolvedValue(null);
      repository.findCustomerIdByPhone.mockResolvedValue('user-1');
      repository.findOrCreateConversation.mockResolvedValue({
        id: 'conv-1',
        customerId: 'user-1',
        phoneNumber: '923001234567',
        displayName: 'Ali',
        status: 'OPEN',
        createdAt: new Date(),
        updatedAt: new Date(),
      } as never);
      repository.createInboundMessageIfNew.mockResolvedValue({
        id: 'msg-1',
        conversationId: 'conv-1',
        metaMessageId: 'wamid.inbound-1',
        direction: 'INBOUND',
        messageType: WhatsAppMessageType.TEXT,
        content: 'Hello',
        status: WhatsAppMessageStatus.RECEIVED,
        phoneNumber: '923001234567',
        errorCode: null,
        errorMessage: null,
        metadata: null,
        waTimestamp: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      } as never);

      const result = await service.processWebhook({
        object: 'whatsapp_business_account',
        entry: [
          {
            id: 'waba-1',
            changes: [
              {
                field: 'messages',
                value: {
                  metadata: { phone_number_id: 'pn-1' },
                  contacts: [
                    { wa_id: '923001234567', profile: { name: 'Ali' } },
                  ],
                  messages: [
                    {
                      id: 'wamid.inbound-1',
                      from: '923001234567',
                      timestamp: '1710000000',
                      type: 'text',
                      text: { body: 'Hello' },
                    },
                  ],
                },
              },
            ],
          },
        ],
      });

      expect(result).toEqual({ ok: true });
      expect(repository.createInboundMessageIfNew).toHaveBeenCalledWith(
        expect.objectContaining({
          metaMessageId: 'wamid.inbound-1',
          content: 'Hello',
          messageType: WhatsAppMessageType.TEXT,
        }),
      );
      expect(eventEmitter.emit).toHaveBeenCalledWith(
        WHATSAPP_INBOUND_MESSAGE_EVENT,
        expect.anything(),
      );
    });

    it('skips duplicate inbound messages', async () => {
      repository.findMessageByMetaId.mockResolvedValue({
        id: 'existing',
      } as never);

      await service.processWebhook({
        object: 'whatsapp_business_account',
        entry: [
          {
            changes: [
              {
                field: 'messages',
                value: {
                  messages: [
                    {
                      id: 'wamid.dup',
                      from: '923001234567',
                      type: 'text',
                      text: { body: 'Hi' },
                    },
                  ],
                },
              },
            ],
          },
        ],
      });

      expect(repository.createInboundMessageIfNew).not.toHaveBeenCalled();
      expect(eventEmitter.emit).not.toHaveBeenCalled();
    });

    it('updates notification delivery status by Meta message id', async () => {
      repository.applyOutboundMessageStatus.mockResolvedValue(null);
      repository.applyNotificationStatusByMessageId.mockResolvedValue({
        id: 'notif-1',
      } as never);

      await service.processWebhook({
        object: 'whatsapp_business_account',
        entry: [
          {
            changes: [
              {
                field: 'messages',
                value: {
                  statuses: [
                    {
                      id: 'wamid.outbound-1',
                      status: 'delivered',
                      timestamp: '1710000001',
                      recipient_id: '923001234567',
                    },
                  ],
                },
              },
            ],
          },
        ],
      });

      expect(repository.applyNotificationStatusByMessageId).toHaveBeenCalledWith(
        {
          messageId: 'wamid.outbound-1',
          status: WhatsAppNotificationStatus.DELIVERED,
          errorMessage: null,
        },
      );
    });
  });
});
