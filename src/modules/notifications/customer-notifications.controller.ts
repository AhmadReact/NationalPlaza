import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthenticatedUser } from '../auth/interfaces/jwt-payload.interface';
import {
  QueryNotificationsDto,
  RegisterPushDeviceDto,
} from './dto/notification.dto';
import { NotificationsService } from './notifications.service';

@ApiTags('Customer Notifications')
@ApiBearerAuth()
@Controller('customer/notifications')
export class CustomerNotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get('devices')
  @ApiOperation({ summary: 'List registered push devices' })
  listDevices(@CurrentUser() user: AuthenticatedUser) {
    return this.notificationsService.listDevices(user.id);
  }

  @Post('devices')
  @ApiOperation({ summary: 'Register or refresh a push device token' })
  registerDevice(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: RegisterPushDeviceDto,
  ) {
    return this.notificationsService.registerDevice(user, dto);
  }

  @Delete('devices/:id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Remove a push device' })
  removeDevice(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.notificationsService.removeDevice(user.id, id);
  }

  @Get()
  @ApiOperation({ summary: 'List notifications sent to the current user' })
  listMine(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: QueryNotificationsDto,
  ) {
    return this.notificationsService.listMine(user.id, query);
  }
}
