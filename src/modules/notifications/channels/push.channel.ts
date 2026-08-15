import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NotificationChannel } from '../../../generated/prisma/client';
import {
  ChannelSendInput,
  ChannelSendResult,
  NotificationChannelSender,
} from './notification-channel.interface';

@Injectable()
export class PushChannel implements NotificationChannelSender {
  readonly channel = NotificationChannel.PUSH;
  private readonly logger = new Logger(PushChannel.name);

  constructor(private readonly configService: ConfigService) {}

  async send(input: ChannelSendInput): Promise<ChannelSendResult> {
    const serverKey = this.configService.get<string>('push.fcmServerKey');

    if (!serverKey) {
      this.logger.log(
        `[DEV PUSH] to=${input.to} title=${input.subject ?? ''} body=${input.body}`,
      );
      return { success: true, providerMessageId: `dev-push-${Date.now()}` };
    }

    try {
      const response = await fetch('https://fcm.googleapis.com/fcm/send', {
        method: 'POST',
        headers: {
          Authorization: `key=${serverKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          to: input.to,
          notification: {
            title: input.subject?.trim() || 'Notification',
            body: input.body,
          },
          data: input.metadata ?? {},
        }),
      });

      const payload = (await response.json()) as {
        message_id?: number | string;
        multicast_id?: number;
        success?: number;
        failure?: number;
        results?: Array<{ message_id?: string; error?: string }>;
        error?: string;
      };

      if (!response.ok || payload.failure === 1 || payload.error) {
        const error =
          payload.results?.[0]?.error ||
          payload.error ||
          `HTTP ${response.status}`;
        return { success: false, error };
      }

      const messageId =
        payload.results?.[0]?.message_id ||
        (payload.message_id != null ? String(payload.message_id) : undefined);

      return { success: true, providerMessageId: messageId };
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Push send failed';
      this.logger.error(`Push send failed: ${message}`);
      return { success: false, error: message };
    }
  }
}
