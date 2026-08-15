import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  Body,
  Header,
} from '@nestjs/common';
import { ApiExcludeController, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipTransform } from '../../common/decorators/skip-transform.decorator';
import { Public } from '../auth/decorators/public.decorator';
import { WhatsAppWebhookService } from './whatsapp-webhook.service';

@ApiTags('Webhooks')
@ApiExcludeController()
@Public()
@SkipTransform()
@Controller('webhooks/whatsapp')
export class WhatsAppWebhookController {
  constructor(private readonly webhookService: WhatsAppWebhookService) {}

  @Get()
  @Header('Content-Type', 'text/plain; charset=utf-8')
  @ApiOperation({ summary: 'Meta WhatsApp webhook verification' })
  verify(
    @Query('hub.mode') mode?: string,
    @Query('hub.verify_token') token?: string,
    @Query('hub.challenge') challenge?: string,
  ): string {
    return this.webhookService.verifySubscription({ mode, token, challenge });
  }

  @Post()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Meta WhatsApp webhook receiver' })
  async receive(@Body() body: unknown): Promise<{ ok: true }> {
    return this.webhookService.processWebhook(body);
  }
}
