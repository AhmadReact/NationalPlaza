import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';

export interface SendMailOptions {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transporter: Transporter | null;
  private readonly from: string;

  constructor(private readonly configService: ConfigService) {
    this.from = this.configService.getOrThrow<string>('mail.from');
    const host = this.configService.get<string>('mail.host');

    if (host) {
      this.transporter = nodemailer.createTransport({
        host,
        port: this.configService.get<number>('mail.port') ?? 587,
        secure: false,
        auth: {
          user: this.configService.get<string>('mail.user'),
          pass: this.configService.get<string>('mail.pass'),
        },
      });
    } else {
      this.transporter = null;
      this.logger.warn(
        'MAIL_HOST not set — emails will be logged to the console',
      );
    }
  }

  async sendMail(options: SendMailOptions): Promise<void> {
    if (!this.transporter) {
      this.logger.log(
        `[DEV MAIL] to=${options.to} subject=${options.subject}\n${options.text ?? options.html}`,
      );
      return;
    }

    await this.transporter.sendMail({
      from: this.from,
      to: options.to,
      subject: options.subject,
      html: options.html,
      text: options.text,
    });
  }

  async sendEmailVerification(to: string, token: string): Promise<void> {
    const appUrl = this.configService.getOrThrow<string>('appUrl');
    const link = `${appUrl}/api/auth/verify-email?token=${token}`;

    await this.sendMail({
      to,
      subject: 'Verify your email',
      text: `Verify your email: ${link}`,
      html: `<p>Verify your email by clicking <a href="${link}">this link</a>.</p><p>Or use token: <code>${token}</code></p>`,
    });
  }

  async sendPasswordReset(to: string, token: string): Promise<void> {
    const appUrl = this.configService.getOrThrow<string>('appUrl');
    const link = `${appUrl}/reset-password?token=${token}`;

    await this.sendMail({
      to,
      subject: 'Reset your password',
      text: `Reset your password: ${link}`,
      html: `<p>Reset your password by clicking <a href="${link}">this link</a>.</p><p>Or use token: <code>${token}</code></p>`,
    });
  }
}
