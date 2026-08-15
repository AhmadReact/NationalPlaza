import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NotificationChannel } from '../../../generated/prisma/client';
import {
  ChannelSendInput,
  ChannelSendResult,
  NotificationChannelSender,
} from './notification-channel.interface';

@Injectable()
export class SmsChannel implements NotificationChannelSender {
  readonly channel = NotificationChannel.SMS;
  private readonly logger = new Logger(SmsChannel.name);

  constructor(private readonly configService: ConfigService) {}

  async send(input: ChannelSendInput): Promise<ChannelSendResult> {
    const accountSid = this.configService.get<string>('sms.twilioAccountSid');
    const authToken = this.configService.get<string>('sms.twilioAuthToken');
    const from = this.configService.get<string>('sms.twilioFromNumber');

    if (!accountSid || !authToken || !from) {
      this.logger.log(
        `[DEV SMS] to=${input.to} body=${input.body.slice(0, 160)}`,
      );
      return { success: true, providerMessageId: `dev-sms-${Date.now()}` };
    }

    try {
      const credentials = Buffer.from(`${accountSid}:${authToken}`).toString(
        'base64',
      );
      const body = new URLSearchParams({
        To: input.to,
        From: from,
        Body: input.body,
      });

      const response = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`,
        {
          method: 'POST',
          headers: {
            Authorization: `Basic ${credentials}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body,
        },
      );

      const payload = (await response.json()) as {
        sid?: string;
        message?: string;
        error_message?: string;
      };

      if (!response.ok) {
        const error =
          payload.error_message || payload.message || `HTTP ${response.status}`;
        return { success: false, error };
      }

      return { success: true, providerMessageId: payload.sid };
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'SMS send failed';
      this.logger.error(`SMS send failed: ${message}`);
      return { success: false, error: message };
    }
  }
}
