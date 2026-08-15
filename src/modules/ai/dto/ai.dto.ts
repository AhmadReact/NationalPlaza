import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { AiMessageRole } from '../../../generated/prisma/client';

export class ProductSearchDto {
  @ApiPropertyOptional({
    example: 1500,
    description: 'Maximum budget (matches salePrice when set, else price)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  budget?: number;

  @ApiPropertyOptional({ example: 'Laptops' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  category?: string;

  @ApiPropertyOptional({ example: 'Apple' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  brand?: string;

  @ApiPropertyOptional({ example: 'gaming OLED 16GB' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  keywords?: string;

  @ApiPropertyOptional({ default: 8, minimum: 1, maximum: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(20)
  limit?: number;
}
export class CreateConversationDto {
  @ApiPropertyOptional({ example: 'Laptop recommendations' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  title?: string;
}

export class UpdateConversationDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  isArchived?: boolean;
}

export class SendMessageDto {
  @ApiProperty({ example: 'I need a gaming laptop under $1500' })
  @IsString()
  @MinLength(1)
  @MaxLength(8000)
  content!: string;

  @ApiPropertyOptional({
    default: false,
    description: 'When true on non-stream endpoint, still returns full JSON',
  })
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true' || value === '1')
  @IsBoolean()
  remember?: boolean;
}

export class UpsertMemoryDto {
  @ApiProperty({ example: 'budget' })
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  key!: string;

  @ApiProperty({ example: 'Under $1500' })
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  value!: string;

  @ApiPropertyOptional({
    description: 'Scope to this conversation only when true',
    default: false,
  })
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  conversationScoped?: boolean;
}

export class QueryConversationsDto {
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

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => {
    if (value === 'true' || value === true || value === '1') return true;
    if (value === 'false' || value === false || value === '0') return false;
    return value as boolean;
  })
  @IsBoolean()
  archived?: boolean;
}

export class QueryMessagesDto {
  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ default: 50, minimum: 1, maximum: 200 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number = 50;
}

export class AiMessageResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  conversationId!: string;

  @ApiProperty({ enum: AiMessageRole })
  role!: AiMessageRole;

  @ApiProperty()
  content!: string;

  @ApiPropertyOptional({ nullable: true })
  responseId!: string | null;

  @ApiPropertyOptional({ nullable: true })
  inputTokens!: number | null;

  @ApiPropertyOptional({ nullable: true })
  outputTokens!: number | null;

  @ApiProperty()
  createdAt!: Date;
}

export class AiConversationResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  userId!: string;

  @ApiPropertyOptional({ nullable: true })
  title!: string | null;

  @ApiPropertyOptional({ nullable: true })
  summary!: string | null;

  @ApiPropertyOptional({ nullable: true })
  model!: string | null;

  @ApiProperty()
  isArchived!: boolean;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}

export class AiMemoryResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  key!: string;

  @ApiProperty()
  value!: string;

  @ApiProperty()
  source!: string;

  @ApiPropertyOptional({ nullable: true })
  conversationId!: string | null;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}

export class ChatResponseDto {
  @ApiProperty({ type: AiMessageResponseDto })
  userMessage!: AiMessageResponseDto;

  @ApiProperty({ type: AiMessageResponseDto })
  assistantMessage!: AiMessageResponseDto;

  @ApiProperty({ type: AiConversationResponseDto })
  conversation!: AiConversationResponseDto;
}
