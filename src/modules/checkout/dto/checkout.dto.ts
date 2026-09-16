import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

export class CheckoutRequestDto {
  @ApiProperty({ description: 'Saved shipping address id' })
  @IsUUID()
  shippingAddressId!: string;

  @ApiPropertyOptional({
    description:
      'Saved billing address id (required when billingSameAsShipping is false)',
  })
  @ValidateIf((dto: CheckoutRequestDto) => dto.billingSameAsShipping === false)
  @IsUUID()
  billingAddressId?: string;

  @ApiPropertyOptional({
    default: true,
    description: 'When true, billing address copies shipping address',
  })
  @IsOptional()
  @IsBoolean()
  billingSameAsShipping?: boolean = true;

  @ApiProperty({ description: 'Selected delivery method id' })
  @IsUUID()
  deliveryMethodId!: string;

  @ApiPropertyOptional({ example: 'SAVE10' })
  @IsOptional()
  @IsString()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() || undefined : value,
  )
  couponCode?: string;

  @ApiPropertyOptional({ example: 'Please leave at the front desk' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}

export class PlaceOrderRequestDto extends CheckoutRequestDto {
  @ApiProperty({
    example: '123456',
    description: '6-digit WhatsApp OTP sent after POST /customer/checkout/otp',
  })
  @IsString()
  @Matches(/^\d{6}$/, { message: 'OTP must be a 6-digit code' })
  otp!: string;
}

/** Inline address for guest checkout (no saved address account required). */
export class CheckoutAddressInputDto {
  @ApiProperty({ example: 'Jane Doe' })
  @IsString()
  @IsNotEmpty()
  @MinLength(2)
  @MaxLength(120)
  fullName!: string;

  @ApiPropertyOptional({ example: '+1234567890' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  @Matches(/^[+\d][\d\s()-]*$/, {
    message: 'phone must be a valid phone number',
  })
  phone?: string;

  @ApiProperty({ example: '123 Main St' })
  @IsString()
  @IsNotEmpty()
  @MinLength(2)
  @MaxLength(200)
  line1!: string;

  @ApiPropertyOptional({ example: 'Apt 4B' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  line2?: string;

  @ApiProperty({ example: 'New York' })
  @IsString()
  @IsNotEmpty()
  @MinLength(2)
  @MaxLength(100)
  city!: string;

  @ApiPropertyOptional({ example: 'NY' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  state?: string;

  @ApiPropertyOptional({ example: '10001' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(20)
  @Transform(({ value }) => {
    if (typeof value !== 'string') {
      return value;
    }
    const trimmed = value.trim();
    return trimmed === '' ? undefined : trimmed;
  })
  postalCode?: string;

  @ApiPropertyOptional({ example: 'US', default: 'US' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(2)
  @Matches(/^[A-Z]{2}$/, {
    message: 'country must be a 2-letter ISO code',
  })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  country?: string;
}

export class GuestCheckoutRequestDto {
  @ApiProperty({
    description: 'Guest cart token from POST /api/cart/guest',
    example: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
  })
  @IsUUID()
  guestToken!: string;

  @ApiProperty({ example: 'guest@example.com' })
  @IsEmail()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  email!: string;

  @ApiPropertyOptional({ example: '+15551234567' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  @Matches(/^[+\d][\d\s()-]*$/, {
    message: 'phone must be a valid phone number',
  })
  phone?: string;

  @ApiProperty({ type: CheckoutAddressInputDto })
  @ValidateNested()
  @Type(() => CheckoutAddressInputDto)
  shippingAddress!: CheckoutAddressInputDto;

  @ApiPropertyOptional({
    default: true,
    description: 'When true, billing address copies shipping address',
  })
  @IsOptional()
  @IsBoolean()
  billingSameAsShipping?: boolean = true;

  @ApiPropertyOptional({
    type: CheckoutAddressInputDto,
    description: 'Required when billingSameAsShipping is false',
  })
  @ValidateIf(
    (dto: GuestCheckoutRequestDto) => dto.billingSameAsShipping === false,
  )
  @ValidateNested()
  @Type(() => CheckoutAddressInputDto)
  billingAddress?: CheckoutAddressInputDto;

  @ApiProperty({ description: 'Selected delivery method id' })
  @IsUUID()
  deliveryMethodId!: string;

  @ApiPropertyOptional({ example: 'SAVE10' })
  @IsOptional()
  @IsString()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() || undefined : value,
  )
  couponCode?: string;

  @ApiPropertyOptional({ example: 'Please leave at the front desk' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}

export class GuestPlaceOrderRequestDto extends GuestCheckoutRequestDto {
  @ApiProperty({
    example: '123456',
    description: '6-digit WhatsApp OTP sent after POST /checkout/guest/otp',
  })
  @IsString()
  @Matches(/^\d{6}$/, { message: 'OTP must be a 6-digit code' })
  otp!: string;
}

export class CheckoutOtpResponseDto {
  @ApiProperty({
    example: '+923***4567',
    description: 'Masked WhatsApp number the OTP was sent to',
  })
  phoneMasked!: string;

  @ApiProperty({ example: 300, description: 'Seconds until the OTP expires' })
  expiresInSeconds!: number;

  @ApiProperty({
    example: 60,
    description: 'Seconds before another OTP can be requested',
  })
  resendAvailableInSeconds!: number;
}

export class CheckoutAddressSnapshotDto {
  @ApiProperty()
  fullName!: string;

  @ApiPropertyOptional({ nullable: true })
  phone?: string | null;

  @ApiProperty()
  line1!: string;

  @ApiPropertyOptional({ nullable: true })
  line2?: string | null;

  @ApiProperty()
  city!: string;

  @ApiPropertyOptional({ nullable: true })
  state?: string | null;

  @ApiProperty()
  postalCode!: string;

  @ApiProperty()
  country!: string;
}

export class CheckoutLineItemDto {
  @ApiProperty()
  productId!: string;

  @ApiProperty()
  productName!: string;

  @ApiProperty()
  sku!: string;

  @ApiProperty()
  quantity!: number;

  @ApiProperty({ example: 119.99 })
  unitPrice!: number;

  @ApiProperty({ example: 239.98 })
  lineTotal!: number;
}

export class ShippingBreakdownDto {
  @ApiProperty({ example: 400 })
  shipmentCharges!: number;

  @ApiProperty({ example: 0 })
  cashHandling!: number;

  @ApiProperty({ example: 0 })
  insuranceCharges!: number;

  @ApiProperty({ example: 73.6 })
  gstAmount!: number;

  @ApiProperty({ example: 60 })
  fuelSurchargeAmount!: number;

  @ApiProperty({ example: 533.6 })
  total!: number;
}

export class OrderSummaryDto {
  @ApiProperty({ type: [CheckoutLineItemDto] })
  items!: CheckoutLineItemDto[];

  @ApiProperty({ example: 299.97 })
  subtotal!: number;

  @ApiPropertyOptional({ example: 'SAVE10', nullable: true })
  couponCode?: string | null;

  @ApiProperty({ example: 10 })
  discountAmount!: number;

  @ApiProperty({ example: 'Express Shipping' })
  deliveryMethodName!: string;

  @ApiProperty({ example: 'LCS' })
  deliveryMethodCode!: string;

  @ApiProperty({
    example: true,
    description:
      'True for LCS: checkout quotes shipping live. False for A TO Z Cargo.',
  })
  quotesLiveRates!: boolean;

  @ApiProperty({
    example: 533.6,
    description:
      'Live LCS tariff when quotesLiveRates is true; otherwise 0 until staff confirm.',
  })
  shippingAmount!: number;

  @ApiProperty({
    example: false,
    description:
      'True for A TO Z Cargo until staff enter shipping. False when LCS already quoted.',
  })
  shippingPending!: boolean;

  @ApiPropertyOptional({
    example: 'Our representative will tell you the shipping charges.',
    nullable: true,
  })
  shippingMessage!: string | null;

  @ApiPropertyOptional({
    type: ShippingBreakdownDto,
    description: 'Present when LCS quoted live rates',
  })
  shippingBreakdown?: ShippingBreakdownDto;

  @ApiProperty({
    example: 0.08,
    description: 'Tax rate applied to taxable amount',
  })
  taxRate!: number;

  @ApiProperty({ example: 23.2 })
  taxAmount!: number;

  @ApiProperty({
    example: 289.97,
    description: 'subtotal - discount (before shipping/tax)',
  })
  taxableAmount!: number;

  @ApiProperty({
    example: 313.17,
    description:
      'taxable + tax + shipping. Shipping is 0 for A TO Z until staff confirm.',
  })
  total!: number;

  @ApiProperty({ type: CheckoutAddressSnapshotDto })
  shippingAddress!: CheckoutAddressSnapshotDto;

  @ApiProperty({ type: CheckoutAddressSnapshotDto })
  billingAddress!: CheckoutAddressSnapshotDto;

  @ApiProperty()
  billingSameAsShipping!: boolean;

  @ApiPropertyOptional({
    example: 'guest@example.com',
    description: 'Present on guest checkout summaries',
  })
  guestEmail?: string | null;

  @ApiPropertyOptional({
    example: '+15551234567',
    nullable: true,
    description: 'Present on guest checkout summaries',
  })
  guestPhone?: string | null;
}
