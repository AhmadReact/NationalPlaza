import { Injectable, Logger } from '@nestjs/common';
import { NotificationChannel } from '../../../generated/prisma/client';
import { MailService } from '../../mail/mail.service';
import {
  ChannelSendInput,
  ChannelSendResult,
  NotificationChannelSender,
} from './notification-channel.interface';

@Injectable()
export class EmailChannel implements NotificationChannelSender {
  readonly channel = NotificationChannel.EMAIL;
  private readonly logger = new Logger(EmailChannel.name);

  constructor(private readonly mailService: MailService) {}

  async send(input: ChannelSendInput): Promise<ChannelSendResult> {
    try {
      await this.mailService.sendMail({
        to: input.to,
        subject: input.subject?.trim() || 'Notification',
        html: input.body,
        text: input.body
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim(),
      });
      return { success: true };
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Email send failed';
      this.logger.error(`Email send failed: ${message}`);
      return { success: false, error: message };
    }
  }
}
