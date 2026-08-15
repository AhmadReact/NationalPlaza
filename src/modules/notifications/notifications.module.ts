import { Module } from '@nestjs/common';
import { MailModule } from '../mail/mail.module';
import { EmailChannel } from './channels/email.channel';
import { PushChannel } from './channels/push.channel';
import { SmsChannel } from './channels/sms.channel';
import { CustomerNotificationsController } from './customer-notifications.controller';
import { NotificationTemplatesController } from './notification-templates.controller';
import { NotificationTemplatesService } from './notification-templates.service';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import {
  NotificationRepository,
  NotificationTemplateRepository,
  PushDeviceRepository,
} from './repositories/notification.repository';

@Module({
  imports: [MailModule],
  controllers: [
    NotificationTemplatesController,
    NotificationsController,
    CustomerNotificationsController,
  ],
  providers: [
    NotificationTemplatesService,
    NotificationsService,
    NotificationTemplateRepository,
    NotificationRepository,
    PushDeviceRepository,
    EmailChannel,
    SmsChannel,
    PushChannel,
  ],
  exports: [NotificationsService, NotificationTemplatesService],
})
export class NotificationsModule {}
