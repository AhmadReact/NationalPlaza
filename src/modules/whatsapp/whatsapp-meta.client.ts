import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { sanitizeErrorMessage } from './utils/sanitize.util';
import {
  RETRYABLE_HTTP_STATUS,
  WhatsAppApiErrorBody,
  WhatsAppApiSuccess,
  WhatsAppMessageRequest,
  WhatsAppSendResult,
  WhatsAppTemplateComponent,
  WhatsAppTemplateMessageRequest,
  WhatsAppTemplateParameter,
  WhatsAppTextMessageRequest,
} from './types/whatsapp.types';

@Injectable()
export class WhatsAppMetaClient {
  private readonly logger = new Logger(WhatsAppMetaClient.name);

  constructor(private readonly configService: ConfigService) {}

  buildTextMessage(to: string, body: string): WhatsAppTextMessageRequest {
    return {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to,
      type: 'text',
      text: { preview_url: false, body },
    };
  }

  buildTemplateMessage(
    to: string,
    templateName: string,
    languageCode: string,
    parameters: string[],
    urlButtonSuffix?: string,
  ): WhatsAppTemplateMessageRequest {
    const request: WhatsAppTemplateMessageRequest = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to,
      type: 'template',
      template: {
        name: templateName,
        language: { code: languageCode },
      },
    };

    const components: WhatsAppTemplateComponent[] = [];

    if (parameters.length > 0) {
      components.push({
        type: 'body',
        parameters: parameters.map((text) => ({ type: 'text', text })),
      });
    }

    const buttonSuffix = urlButtonSuffix?.trim();
    if (buttonSuffix) {
      components.push({
        type: 'button',
        sub_type: 'url',
        index: '0',
        parameters: [{ type: 'text', text: buttonSuffix }],
      });
    }

    if (components.length > 0) {
      request.template.components = components;
    }

    return request;
  }

  /**
   * Authentication (OTP) templates require the code in both the body and the
   * copy-code button. Meta stores the button as type OTP on create, but the
   * send payload uses sub_type "url".
   */
  buildAuthenticationOtpMessage(
    to: string,
    templateName: string,
    languageCode: string,
    otp: string,
  ): WhatsAppTemplateMessageRequest {
    const otpParameter: WhatsAppTemplateParameter = { type: 'text', text: otp };

    return {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to,
      type: 'template',
      template: {
        name: templateName,
        language: { code: languageCode },
        components: [
          {
            type: 'body',
            parameters: [otpParameter],
          },
          {
            type: 'button',
            sub_type: 'url',
            index: '0',
            parameters: [otpParameter],
          },
        ],
      },
    };
  }

  async sendMessage(
    payload: WhatsAppMessageRequest,
  ): Promise<WhatsAppSendResult> {
    const accessToken = this.getAccessToken();
    const url = this.getMessagesUrl();
    const timeoutMs = this.getTimeoutMs();
    const maxRetries = this.getMaxRetries();

    if (!accessToken || !url) {
      return {
        success: false,
        retryable: false,
        error: 'WhatsApp Cloud API is not configured',
      };
    }

    let lastResult: WhatsAppSendResult = {
      success: false,
      retryable: false,
      error: 'WhatsApp send failed',
    };

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      lastResult = await this.postMessage(url, accessToken, payload, timeoutMs);

      if (
        lastResult.success ||
        !lastResult.retryable ||
        attempt === maxRetries
      ) {
        return lastResult;
      }

      const delayMs = Math.min(1000 * 2 ** (attempt - 1), 8000);
      this.logger.warn(
        `WhatsApp API retry ${attempt}/${maxRetries} after ${lastResult.statusCode ?? 'network'} error`,
      );
      await this.sleep(delayMs);
    }

    return lastResult;
  }

  private async postMessage(
    url: string,
    accessToken: string,
    payload: WhatsAppMessageRequest,
    timeoutMs: number,
  ): Promise<WhatsAppSendResult> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      const raw = await response.text();
      const parsed = this.parseJson(raw);

      if (!response.ok) {
        const error = this.extractError(parsed, response.status, accessToken);
        return {
          success: false,
          statusCode: response.status,
          retryable: RETRYABLE_HTTP_STATUS.has(response.status),
          error,
        };
      }

      const success = parsed as WhatsAppApiSuccess;
      const messageId = success.messages?.[0]?.id;
      const messageStatus = success.messages?.[0]?.message_status;
      const waId = success.contacts?.[0]?.wa_id;

      if (!messageId) {
        return {
          success: false,
          statusCode: response.status,
          retryable: false,
          error: sanitizeErrorMessage(
            'WhatsApp API returned no message id',
            accessToken,
          ),
        };
      }

      return {
        success: true,
        messageId,
        waId,
        messageStatus,
        statusCode: response.status,
        retryable: false,
      };
    } catch (error) {
      const retryable =
        error instanceof Error &&
        (error.name === 'AbortError' ||
          error.name === 'TimeoutError' ||
          error.message.includes('fetch failed') ||
          error.message.includes('network'));

      return {
        success: false,
        retryable,
        error: sanitizeErrorMessage(
          error instanceof Error ? error.message : 'WhatsApp request failed',
          accessToken,
        ),
      };
    } finally {
      clearTimeout(timer);
    }
  }

  private parseJson(raw: string): WhatsAppApiSuccess | WhatsAppApiErrorBody {
    if (!raw) {
      return {};
    }
    try {
      return JSON.parse(raw) as WhatsAppApiSuccess | WhatsAppApiErrorBody;
    } catch {
      return { error: { message: 'Invalid JSON from WhatsApp API' } };
    }
  }

  private extractError(
    body: WhatsAppApiSuccess | WhatsAppApiErrorBody,
    status: number,
    accessToken: string,
  ): string {
    const apiError = (body as WhatsAppApiErrorBody).error;
    const message =
      apiError?.message || `WhatsApp API request failed with HTTP ${status}`;
    return sanitizeErrorMessage(message, accessToken);
  }

  private getAccessToken(): string | undefined {
    const token = this.configService.get<string>('whatsapp.accessToken');
    return token?.trim() || undefined;
  }

  private getMessagesUrl(): string | undefined {
    const apiUrl = (
      this.configService.get<string>('whatsapp.apiUrl') ??
      'https://graph.facebook.com'
    ).replace(/\/+$/, '');
    const version =
      this.configService.get<string>('whatsapp.apiVersion') ?? 'v21.0';
    const phoneNumberId = this.configService
      .get<string>('whatsapp.phoneNumberId')
      ?.trim();

    if (!phoneNumberId) {
      return undefined;
    }

    return `${apiUrl}/${version}/${phoneNumberId}/messages`;
  }

  private getTimeoutMs(): number {
    const timeout = this.configService.get<number>('whatsapp.requestTimeoutMs');
    return Number.isFinite(timeout) && (timeout as number) > 0
      ? (timeout as number)
      : 10_000;
  }

  private getMaxRetries(): number {
    const retries = this.configService.get<number>('whatsapp.maxRetries');
    if (!Number.isFinite(retries) || (retries as number) < 1) {
      return 3;
    }
    return Math.min(retries as number, 5);
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
