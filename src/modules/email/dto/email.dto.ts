import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsEmail,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  EmailNotificationStatus,
  EmailNotificationType,
} from '../../../generated/prisma/client';

export class EmailTestMessageDto {
  @ApiProperty({ example: 'customer@example.com' })
  @IsEmail()
  @IsNotEmpty()
  to!: string;

  @ApiPropertyOptional({
    enum: EmailNotificationType,
    default: EmailNotificationType.ORDER_CONFIRMATION,
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.toUpperCase() : value,
  )
  @IsEnum(EmailNotificationType)
  type?: EmailNotificationType;
}

export class EmailHealthResponseDto {
  @ApiProperty()
  configured!: boolean;

  @ApiProperty()
  fromConfigured!: boolean;

  @ApiProperty()
  replyToConfigured!: boolean;

  @ApiProperty()
  frontendUrlConfigured!: boolean;
}

export class QueryEmailNotificationsDto {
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

  @ApiPropertyOptional({ enum: EmailNotificationStatus })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.toUpperCase() : value,
  )
  @IsEnum(EmailNotificationStatus)
  status?: EmailNotificationStatus;

  @ApiPropertyOptional({ enum: EmailNotificationType })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.toUpperCase() : value,
  )
  @IsEnum(EmailNotificationType)
  type?: EmailNotificationType;

  @ApiPropertyOptional({ description: 'Filter by order UUID' })
  @IsOptional()
  @IsUUID()
  orderId?: string;

  @ApiPropertyOptional({
    description: 'Search by order number or recipient email',
  })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  search?: string;
}
