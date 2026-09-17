import { Module } from '@nestjs/common';
import { WhatsAppAdminRecipientRepository } from './repositories/whatsapp-admin-recipient.repository';
import { WhatsAppNotificationRepository } from './repositories/whatsapp-notification.repository';
import { WhatsAppWebhookRepository } from './repositories/whatsapp-webhook.repository';
import { WhatsAppInboundListener } from './whatsapp-inbound.listener';
import { WhatsAppController } from './whatsapp.controller';
import { WhatsAppOrderListener } from './whatsapp.listener';
import { WhatsAppMetaClient } from './whatsapp-meta.client';
import { WhatsAppService } from './whatsapp.service';
import { WhatsAppWebhookController } from './whatsapp-webhook.controller';
import { WhatsAppWebhookService } from './whatsapp-webhook.service';

@Module({
  controllers: [WhatsAppController, WhatsAppWebhookController],
  providers: [
    WhatsAppService,
    WhatsAppWebhookService,
    WhatsAppMetaClient,
    WhatsAppOrderListener,
    WhatsAppInboundListener,
    WhatsAppNotificationRepository,
    WhatsAppAdminRecipientRepository,
    WhatsAppWebhookRepository,
  ],
  exports: [WhatsAppService, WhatsAppWebhookService],
})
export class WhatsAppModule {}
