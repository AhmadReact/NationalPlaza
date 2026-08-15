import { NotificationChannel } from '../../../generated/prisma/client';

export type ChannelSendInput = {
  to: string;
  subject?: string | null;
  body: string;
  metadata?: Record<string, unknown>;
};

export type ChannelSendResult = {
  success: boolean;
  providerMessageId?: string;
  error?: string;
};

export interface NotificationChannelSender {
  readonly channel: NotificationChannel;
  send(input: ChannelSendInput): Promise<ChannelSendResult>;
}
