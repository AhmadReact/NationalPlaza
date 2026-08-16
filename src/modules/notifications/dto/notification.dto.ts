import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import {
  NotificationChannel,
  NotificationStatus,
  PushPlatform,
} from '../../../generated/prisma/client';

export class CreateNotificationTemplateDto {
  @ApiProperty({ example: 'ORDER_CONFIRMED' })
  @IsString()
  @MinLength(2)
  @MaxLength(64)
  code!: string;

  @ApiProperty({ example: 'Order Confirmed Email' })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiProperty({ enum: NotificationChannel })
  @IsEnum(NotificationChannel)
  channel!: NotificationChannel;

  @ApiPropertyOptional({
    example: 'Order {{orderNumber}} paid',
    description: 'Required for EMAIL/PUSH (title)',
  })
  @ValidateIf(
    (o: CreateNotificationTemplateDto) =>
      o.channel === NotificationChannel.EMAIL ||
      o.channel === NotificationChannel.PUSH,
  )
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  subject?: string;

  @ApiProperty({
    example: 'Hi {{firstName}}, your order {{orderNumber}} is confirmed.',
  })
  @IsString()
  @MinLength(1)
  @MaxLength(10000)
  body!: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateNotificationTemplateDto extends PartialType(
  CreateNotificationTemplateDto,
) {}

export class PreviewTemplateDto {
  @ApiPropertyOptional({
    example: { firstName: 'Jane', orderNumber: 'ORD-1001' },
  })
  @IsOptional()
  @IsObject()
  data?: Record<string, unknown>;
}

export class SendNotificationDto {
  @ApiProperty({ enum: NotificationChannel })
  @IsEnum(NotificationChannel)
  channel!: NotificationChannel;

  @ApiPropertyOptional({
    description: 'Send to this user (resolves email/phone/devices + prefs)',
  })
  @IsOptional()
  @IsUUID()
  userId?: string;

  @ApiPropertyOptional({
    description: 'Direct recipient (email, E.164 phone, or push token)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  to?: string;

  @ApiPropertyOptional({
    example: 'ORDER_SHIPPED',
    description: 'Template code for this channel',
  })
  @IsOptional()
  @IsString()
  templateCode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  subject?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(10000)
  body?: string;

  @ApiPropertyOptional({
    example: { firstName: 'Jane', orderNumber: 'ORD-1001' },
  })
  @IsOptional()
  @IsObject()
  data?: Record<string, unknown>;

  @ApiPropertyOptional({
    description: 'When true, ignore customer channel preferences',
    default: false,
  })
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  ignorePreferences?: boolean;
}

export class QueryNotificationsDto {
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

  @ApiPropertyOptional({ enum: NotificationChannel })
  @IsOptional()
  @IsEnum(NotificationChannel)
  channel?: NotificationChannel;

  @ApiPropertyOptional({ enum: NotificationStatus })
  @IsOptional()
  @IsEnum(NotificationStatus)
  status?: NotificationStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  userId?: string;
}

export class QueryTemplatesDto {
  @ApiPropertyOptional({ enum: NotificationChannel })
  @IsOptional()
  @IsEnum(NotificationChannel)
  channel?: NotificationChannel;
}

export class RegisterPushDeviceDto {
  @ApiProperty({ example: 'fcm-device-token' })
  @IsString()
  @MinLength(10)
  @MaxLength(512)
  token!: string;

  @ApiProperty({ enum: PushPlatform })
  @IsEnum(PushPlatform)
  platform!: PushPlatform;

  @ApiPropertyOptional({ example: 'iPhone 15' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  label?: string;
}

export class NotificationTemplateResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  code!: string;

  @ApiProperty()
  name!: string;

  @ApiPropertyOptional({ nullable: true })
  description!: string | null;

  @ApiProperty({ enum: NotificationChannel })
  channel!: NotificationChannel;

  @ApiPropertyOptional({ nullable: true })
  subject!: string | null;

  @ApiProperty()
  body!: string;

  @ApiProperty()
  isActive!: boolean;

  @ApiProperty({ type: [String] })
  variables!: string[];

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}

export class NotificationResponseDto {
  @ApiProperty()
  id!: string;

  @ApiPropertyOptional({ nullable: true })
  userId!: string | null;

  @ApiPropertyOptional({ nullable: true })
  templateId!: string | null;

  @ApiProperty({ enum: NotificationChannel })
  channel!: NotificationChannel;

  @ApiProperty({ enum: NotificationStatus })
  status!: NotificationStatus;

  @ApiProperty()
  recipient!: string;

  @ApiPropertyOptional({ nullable: true })
  subject!: string | null;

  @ApiProperty()
  body!: string;

  @ApiPropertyOptional({ nullable: true })
  error!: string | null;

  @ApiPropertyOptional({ nullable: true })
  providerMessageId!: string | null;

  @ApiPropertyOptional({ nullable: true })
  metadata!: unknown;

  @ApiPropertyOptional({ nullable: true })
  sentAt!: Date | null;

  @ApiProperty()
  createdAt!: Date;
}

export class PushDeviceResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  token!: string;

  @ApiProperty({ enum: PushPlatform })
  platform!: PushPlatform;

  @ApiPropertyOptional({ nullable: true })
  label!: string | null;

  @ApiProperty()
  isActive!: boolean;

  @ApiPropertyOptional({ nullable: true })
  lastUsedAt!: Date | null;

  @ApiProperty()
  createdAt!: Date;
}
