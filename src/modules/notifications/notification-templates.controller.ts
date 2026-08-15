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
  CreateNotificationTemplateDto,
  PreviewTemplateDto,
  QueryTemplatesDto,
  UpdateNotificationTemplateDto,
} from './dto/notification.dto';
import { NotificationTemplatesService } from './notification-templates.service';

@ApiTags('Notification Templates')
@ApiBearerAuth()
@Permissions(Permission.NOTIFICATIONS)
@Controller('notifications/templates')
export class NotificationTemplatesController {
  constructor(
    private readonly templatesService: NotificationTemplatesService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List notification templates' })
  list(@Query() query: QueryTemplatesDto) {
    return this.templatesService.list(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a notification template' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.templatesService.findOne(id);
  }

  @Post()
  @ApiOperation({ summary: 'Create a notification template' })
  create(@Body() dto: CreateNotificationTemplateDto) {
    return this.templatesService.create(dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a notification template' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateNotificationTemplateDto,
  ) {
    return this.templatesService.update(id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Soft-delete a notification template' })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.templatesService.remove(id);
  }

  @Post(':id/preview')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Preview a template with sample data' })
  preview(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PreviewTemplateDto,
  ) {
    return this.templatesService.preview(id, dto);
  }
}
