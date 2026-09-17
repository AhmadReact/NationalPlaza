import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Permission } from '../../generated/prisma/client';
import { Permissions } from '../auth/decorators/permissions.decorator';
import {
  CreateWhatsAppAdminRecipientDto,
  QueryWhatsAppNotificationsDto,
  UpdateWhatsAppAdminRecipientDto,
  WhatsAppHealthResponseDto,
  WhatsAppTestMessageDto,
} from './dto/whatsapp.dto';
import { WhatsAppService } from './whatsapp.service';

@ApiTags('WhatsApp')
@ApiBearerAuth()
@Permissions(Permission.NOTIFICATIONS)
@Controller('admin/whatsapp')
export class WhatsAppController {
  constructor(private readonly whatsAppService: WhatsAppService) {}

  @Get('health')
  @ApiOperation({
    summary: 'WhatsApp Cloud API configuration check',
    description:
      'Returns whether Meta credentials are present. Never returns the access token.',
  })
  health(): WhatsAppHealthResponseDto {
    return this.whatsAppService.getHealth();
  }

  @Get('recipients')
  @ApiOperation({
    summary: 'List staff WhatsApp numbers for new-order alerts',
  })
  listRecipients() {
    return this.whatsAppService.listAdminRecipients();
  }

  @Post('recipients')
  @ApiOperation({
    summary: 'Add a staff WhatsApp number for new-order alerts',
  })
  createRecipient(@Body() dto: CreateWhatsAppAdminRecipientDto) {
    return this.whatsAppService.createAdminRecipient(dto);
  }

  @Get('recipients/:id')
  @ApiOperation({ summary: 'Get a staff WhatsApp recipient by id' })
  findRecipient(@Param('id', ParseUUIDPipe) id: string) {
    return this.whatsAppService.findAdminRecipient(id);
  }

  @Patch('recipients/:id')
  @ApiOperation({
    summary: 'Update a staff WhatsApp recipient (phone, label, or active)',
  })
  updateRecipient(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateWhatsAppAdminRecipientDto,
  ) {
    return this.whatsAppService.updateAdminRecipient(id, dto);
  }

  @Delete('recipients/:id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Remove a staff WhatsApp recipient' })
  removeRecipient(@Param('id', ParseUUIDPipe) id: string) {
    return this.whatsAppService.removeAdminRecipient(id);
  }

  @Post('test')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Send a WhatsApp test message',
    description:
      'Defaults to the hello_world template (business-initiated). Pass type=text only to test session messages inside the 24-hour window. Meta "accepted" is not the same as delivered.',
  })
  test(@Body() dto: WhatsAppTestMessageDto) {
    return this.whatsAppService.sendTestMessage(dto);
  }

  @Get('notifications')
  @ApiOperation({
    summary: 'List WhatsApp notification history',
    description:
      'Paginated send log for order WhatsApp templates. Admin/manager only. Does not return Meta access tokens.',
  })
  listNotifications(@Query() query: QueryWhatsAppNotificationsDto) {
    return this.whatsAppService.listNotifications(query);
  }

  @Get('notifications/:id')
  @ApiOperation({ summary: 'Get a WhatsApp notification by id' })
  findNotification(@Param('id', ParseUUIDPipe) id: string) {
    return this.whatsAppService.findNotification(id);
  }

  @Post('notifications/:id/retry')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Retry a failed WhatsApp notification',
    description:
      'Admin/manager only. Re-sends a previously failed notification. Duplicate successful sends are skipped.',
  })
  retry(@Param('id', ParseUUIDPipe) id: string) {
    return this.whatsAppService.retryFailedWhatsAppNotification(id);
  }
}
