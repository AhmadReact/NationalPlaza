import { Module } from '@nestjs/common';
import { WhatsAppNotificationRepository } from './repositories/whatsapp-notification.repository';
import { WhatsAppController } from './whatsapp.controller';
import { WhatsAppOrderListener } from './whatsapp.listener';
import { WhatsAppMetaClient } from './whatsapp-meta.client';
import { WhatsAppService } from './whatsapp.service';

@Module({
  controllers: [WhatsAppController],
  providers: [
    WhatsAppService,
    WhatsAppMetaClient,
    WhatsAppOrderListener,
    WhatsAppNotificationRepository,
  ],
  exports: [WhatsAppService],
})
export class WhatsAppModule {}
