import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Resend } from 'resend';
import { EmailController } from './email.controller';
import { EmailOrderListener } from './email.listener';
import { EmailService } from './email.service';
import { RESEND_CLIENT, ResendClient } from './email.types';
import { EmailNotificationRepository } from './repositories/email-notification.repository';

@Module({
  controllers: [EmailController],
  providers: [
    EmailService,
    EmailOrderListener,
    EmailNotificationRepository,
    {
      provide: RESEND_CLIENT,
      inject: [ConfigService],
      useFactory: (configService: ConfigService): ResendClient | null => {
        const apiKey = configService.get<string>('email.resendApiKey')?.trim();
        if (!apiKey) {
          return null;
        }
        return new Resend(apiKey) as unknown as ResendClient;
      },
    },
  ],
  exports: [EmailService],
})
export class EmailModule {}
