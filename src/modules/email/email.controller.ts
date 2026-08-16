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
  EmailHealthResponseDto,
  EmailTestMessageDto,
  QueryEmailNotificationsDto,
} from './dto/email.dto';
import { EmailService } from './email.service';

@ApiTags('Email')
@ApiBearerAuth()
@Permissions(Permission.NOTIFICATIONS)
@Controller('admin/email')
export class EmailController {
  constructor(private readonly emailService: EmailService) {}

  @Get('health')
  @ApiOperation({
    summary: 'Resend email configuration check',
    description:
      'Returns whether Resend credentials are present. Never returns the API key.',
  })
  health(): EmailHealthResponseDto {
    return this.emailService.getHealth();
  }

  @Post('test')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Send a transactional test email',
    description:
      'Admin/developer only. Sends a sample order email through Resend. Does not affect real orders.',
  })
  test(@Body() dto: EmailTestMessageDto) {
    return this.emailService.sendTestEmail(dto);
  }

  @Get('notifications')
  @ApiOperation({
    summary: 'List transactional email history',
    description:
      'Paginated send log for order emails. Admin only. Does not return the Resend API key.',
  })
  listNotifications(@Query() query: QueryEmailNotificationsDto) {
    return this.emailService.listNotifications(query);
  }

  @Get('notifications/:id')
  @ApiOperation({ summary: 'Get a transactional email notification by id' })
  findNotification(@Param('id', ParseUUIDPipe) id: string) {
    return this.emailService.findNotification(id);
  }

  @Post('notifications/:id/retry')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Retry a failed transactional email',
    description:
      'Admin only. Re-sends a previously failed order email using the same idempotency key.',
  })
  retry(@Param('id', ParseUUIDPipe) id: string) {
    return this.emailService.retryFailedEmailNotification(id);
  }
}
