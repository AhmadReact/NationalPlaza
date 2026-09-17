import { Injectable } from '@nestjs/common';
import {
  Prisma,
  WhatsAppAdminRecipient,
} from '../../../generated/prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';

export type CreateWhatsAppAdminRecipientInput = {
  phoneNumber: string;
  label?: string | null;
  isActive?: boolean;
};

export type UpdateWhatsAppAdminRecipientInput = {
  phoneNumber?: string;
  label?: string | null;
  isActive?: boolean;
};

@Injectable()
export class WhatsAppAdminRecipientRepository {
  constructor(private readonly prisma: PrismaService) {}

  list(): Promise<WhatsAppAdminRecipient[]> {
    return this.prisma.whatsAppAdminRecipient.findMany({
      orderBy: { createdAt: 'desc' },
    });
  }

  listActivePhones(): Promise<string[]> {
    return this.prisma.whatsAppAdminRecipient
      .findMany({
        where: { isActive: true },
        select: { phoneNumber: true },
        orderBy: { createdAt: 'asc' },
      })
      .then((rows) => rows.map((row) => row.phoneNumber));
  }

  findById(id: string): Promise<WhatsAppAdminRecipient | null> {
    return this.prisma.whatsAppAdminRecipient.findUnique({
      where: { id },
    });
  }

  findByPhone(phoneNumber: string): Promise<WhatsAppAdminRecipient | null> {
    return this.prisma.whatsAppAdminRecipient.findUnique({
      where: { phoneNumber },
    });
  }

  create(
    data: CreateWhatsAppAdminRecipientInput,
  ): Promise<WhatsAppAdminRecipient> {
    return this.prisma.whatsAppAdminRecipient.create({
      data: {
        phoneNumber: data.phoneNumber,
        label: data.label?.trim() || null,
        isActive: data.isActive ?? true,
      },
    });
  }

  update(
    id: string,
    data: UpdateWhatsAppAdminRecipientInput,
  ): Promise<WhatsAppAdminRecipient> {
    const updateData: Prisma.WhatsAppAdminRecipientUpdateInput = {};
    if (data.phoneNumber !== undefined) {
      updateData.phoneNumber = data.phoneNumber;
    }
    if (data.label !== undefined) {
      updateData.label = data.label?.trim() || null;
    }
    if (data.isActive !== undefined) {
      updateData.isActive = data.isActive;
    }
    return this.prisma.whatsAppAdminRecipient.update({
      where: { id },
      data: updateData,
    });
  }

  delete(id: string): Promise<WhatsAppAdminRecipient> {
    return this.prisma.whatsAppAdminRecipient.delete({
      where: { id },
    });
  }

  isUniqueConstraintError(error: unknown): boolean {
    return (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    );
  }
}
