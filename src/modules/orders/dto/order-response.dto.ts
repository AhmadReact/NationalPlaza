import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { OrderStatus } from '../../../generated/prisma/client';
import {
  CheckoutAddressSnapshotDto,
  CheckoutLineItemDto,
} from '../../checkout/dto/checkout.dto';

export class OrderResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  orderNumber!: string;

  @ApiProperty({ enum: OrderStatus })
  status!: OrderStatus;

  @ApiProperty({ type: [CheckoutLineItemDto] })
  items!: CheckoutLineItemDto[];

  @ApiProperty()
  subtotal!: number;

  @ApiPropertyOptional({ nullable: true })
  couponCode?: string | null;

  @ApiProperty()
  discountAmount!: number;

  @ApiProperty()
  deliveryMethodName!: string;

  @ApiProperty()
  shippingAmount!: number;

  @ApiProperty({
    description:
      'True while status is PENDING and shipping has not been quoted yet (A TO Z Cargo). False when LCS already quoted at checkout.',
  })
  shippingPending!: boolean;

  @ApiPropertyOptional({
    nullable: true,
    example: 'Our representative will tell you the shipping charges.',
  })
  shippingMessage?: string | null;

  @ApiProperty()
  taxRate!: number;

  @ApiProperty()
  taxAmount!: number;

  @ApiProperty()
  total!: number;

  @ApiProperty({ type: CheckoutAddressSnapshotDto })
  shippingAddress!: CheckoutAddressSnapshotDto;

  @ApiProperty({ type: CheckoutAddressSnapshotDto })
  billingAddress!: CheckoutAddressSnapshotDto;

  @ApiProperty()
  billingSameAsShipping!: boolean;

  @ApiPropertyOptional({ nullable: true })
  notes?: string | null;

  @ApiPropertyOptional({
    nullable: true,
    description: 'Guest contact email when order was placed without an account',
  })
  guestEmail?: string | null;

  @ApiPropertyOptional({
    nullable: true,
    description: 'Guest contact phone when order was placed without an account',
  })
  guestPhone?: string | null;

  @ApiPropertyOptional({ nullable: true })
  courier?: string | null;

  @ApiPropertyOptional({ nullable: true })
  trackingNumber?: string | null;

  @ApiPropertyOptional({ nullable: true })
  trackingUrl?: string | null;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}
