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
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Permission } from '../../generated/prisma/client';
import { Public } from '../auth/decorators/public.decorator';
import { Permissions } from '../auth/decorators/permissions.decorator';
import { DeliveryService } from './delivery.service';
import {
  CreateDeliveryMethodDto,
  UpdateDeliveryMethodDto,
} from './dto/delivery-method.dto';

@ApiTags('Delivery Methods')
@Controller('delivery-methods')
export class DeliveryController {
  constructor(private readonly deliveryService: DeliveryService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'List active delivery methods' })
  listPublic() {
    return this.deliveryService.listPublic();
  }

  @Get('admin')
  @ApiBearerAuth()
  @Permissions(Permission.ORDERS)
  @ApiOperation({ summary: 'List all delivery methods (admin)' })
  listAll() {
    return this.deliveryService.listAll();
  }

  @Post()
  @ApiBearerAuth()
  @Permissions(Permission.ORDERS)
  @ApiOperation({ summary: 'Create a delivery method' })
  create(@Body() dto: CreateDeliveryMethodDto) {
    return this.deliveryService.create(dto);
  }

  @Patch(':id')
  @ApiBearerAuth()
  @Permissions(Permission.ORDERS)
  @ApiOperation({ summary: 'Update a delivery method' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDeliveryMethodDto,
  ) {
    return this.deliveryService.update(id, dto);
  }

  @Delete(':id')
  @ApiBearerAuth()
  @Permissions(Permission.ORDERS)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Delete a delivery method' })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.deliveryService.remove(id);
  }
}
