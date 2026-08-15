import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Permission } from '../../generated/prisma/client';
import { Permissions } from '../auth/decorators/permissions.decorator';
import {
  QueryNotificationsDto,
  SendNotificationDto,
} from './dto/notification.dto';
import { NotificationsService } from './notifications.service';

@ApiTags('Notifications')
@ApiBearerAuth()
@Permissions(Permission.NOTIFICATIONS)
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Post('send')
  @ApiOperation({
    summary: 'Send a notification (email, SMS, or push)',
    description:
      'Use templateCode and/or subject+body. For push to a user, pass userId to fan out to registered devices.',
  })
  send(@Body() dto: SendNotificationDto) {
    return this.notificationsService.send(dto);
  }

  @Get()
  @ApiOperation({ summary: 'List notification delivery history' })
  list(@Query() query: QueryNotificationsDto) {
    return this.notificationsService.list(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a notification by id' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.notificationsService.findOne(id);
  }

  @Post(':id/resend')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Resend a previous notification' })
  resend(@Param('id', ParseUUIDPipe) id: string) {
    return this.notificationsService.resend(id);
  }
}
