import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import {
  WhatsAppEventType,
  WhatsAppNotificationStatus,
} from '../../../generated/prisma/client';

export enum WhatsAppTestType {
  TEXT = 'text',
  TEMPLATE = 'template',
}

export class WhatsAppTestMessageDto {
  @ApiProperty({ example: '923001234567' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  phoneNumber!: string;

  @ApiPropertyOptional({
    enum: WhatsAppTestType,
    default: WhatsAppTestType.TEMPLATE,
    description:
      'template = business-initiated (hello_world). text = session message, only delivered inside the 24h customer-care window.',
  })
  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.toLowerCase() : value,
  )
  @IsEnum(WhatsAppTestType)
  type?: WhatsAppTestType;

  @ApiPropertyOptional({
    example: 'Test message from National Electronics',
    description: 'Required when type is text. Ignored for template tests.',
  })
  @ValidateIf(
    (dto: WhatsAppTestMessageDto) => dto.type === WhatsAppTestType.TEXT,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(1024)
  message?: string;

  @ApiPropertyOptional({
    example: 'hello_world',
    description: 'Meta template name. Defaults to WHATSAPP_TEST_TEMPLATE.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(128)
  templateName?: string;
}

export class WhatsAppHealthResponseDto {
  @ApiProperty()
  configured!: boolean;

  @ApiProperty()
  phoneNumberIdConfigured!: boolean;

  @ApiProperty()
  businessAccountIdConfigured!: boolean;

  @ApiProperty({
    description:
      'Whether WHATSAPP_WEBHOOK_VERIFY_TOKEN is set (required for Meta webhook subscribe)',
  })
  webhookVerifyTokenConfigured!: boolean;
}

export class QueryWhatsAppNotificationsDto {
  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @ApiPropertyOptional({ enum: WhatsAppNotificationStatus })
  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.toUpperCase() : value,
  )
  @IsEnum(WhatsAppNotificationStatus)
  status?: WhatsAppNotificationStatus;

  @ApiPropertyOptional({ enum: WhatsAppEventType })
  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.toUpperCase() : value,
  )
  @IsEnum(WhatsAppEventType)
  eventType?: WhatsAppEventType;

  @ApiPropertyOptional({ description: 'Filter by order UUID' })
  @IsOptional()
  @IsUUID()
  orderId?: string;

  @ApiPropertyOptional({
    description: 'Search by order number or phone digits',
  })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  search?: string;
}

export class WhatsAppNotificationResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  orderId!: string;

  @ApiPropertyOptional({ nullable: true })
  orderNumber?: string | null;

  @ApiPropertyOptional({ nullable: true })
  customerId?: string | null;

  @ApiProperty()
  phoneNumber!: string;

  @ApiProperty({ enum: WhatsAppEventType })
  eventType!: WhatsAppEventType;

  @ApiProperty()
  templateName!: string;

  @ApiProperty({ enum: WhatsAppNotificationStatus })
  status!: WhatsAppNotificationStatus;

  @ApiPropertyOptional({ nullable: true })
  messageId?: string | null;

  @ApiPropertyOptional({ nullable: true })
  errorMessage?: string | null;

  @ApiProperty()
  attempts!: number;

  @ApiPropertyOptional({ nullable: true })
  sentAt?: Date | null;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}

export class CreateWhatsAppAdminRecipientDto {
  @ApiProperty({ example: '03001234567' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  phoneNumber!: string;

  @ApiPropertyOptional({ example: 'Store manager' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  label?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateWhatsAppAdminRecipientDto extends PartialType(
  CreateWhatsAppAdminRecipientDto,
) {}

export class WhatsAppAdminRecipientResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  phoneNumber!: string;

  @ApiPropertyOptional({ nullable: true })
  label!: string | null;

  @ApiProperty()
  isActive!: boolean;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}
