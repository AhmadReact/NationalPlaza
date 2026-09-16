import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LcsCitiesService } from './lcs-cities.service';
import { LcsClient } from './lcs.client';
import { isLcsSuccessStatus, parseLcsAmount } from './lcs-city.util';
import {
  LcsQuoteResult,
  LcsShippingBreakdown,
  LcsTariffCharges,
} from './lcs.types';

@Injectable()
export class LcsQuoteService {
  private readonly logger = new Logger(LcsQuoteService.name);
  private readonly quoteCache = new Map<
    string,
    { expiresAt: number; value: LcsQuoteResult }
  >();

  constructor(
    private readonly client: LcsClient,
    private readonly citiesService: LcsCitiesService,
    private readonly configService: ConfigService,
  ) {}

  async quote(params: {
    destinationCity: string;
    itemWeights: Array<{ quantity: number; weightGrams: number | null }>;
    codAmount: number;
  }): Promise<LcsQuoteResult> {
    if (!this.client.isConfigured()) {
      throw new ServiceUnavailableException(
        'Leopards Courier is not configured. Choose A TO Z Cargo or try again later.',
      );
    }

    const originCityId = this.configService.get<number>('lcs.originCityId');
    if (!originCityId) {
      throw new ServiceUnavailableException(
        'LCS origin city is not configured. Choose A TO Z Cargo or try again later.',
      );
    }

    const destination = await this.citiesService.matchDestination(
      params.destinationCity,
    );

    const shipmentType =
      this.configService.get<string>('lcs.shipmentType')?.trim() || 'OVERNIGHT';
    if (
      destination.shipmentTypes.length > 0 &&
      !destination.shipmentTypes.includes(shipmentType)
    ) {
      throw new BadRequestException(
        `Leopards Courier does not offer ${shipmentType} to ${destination.name}. Choose A TO Z Cargo.`,
      );
    }

    const defaultWeight =
      this.configService.get<number>('lcs.defaultWeightGrams') ?? 500;
    const weightGrams = Math.max(
      1,
      params.itemWeights.reduce((sum, item) => {
        const unit = item.weightGrams ?? defaultWeight;
        return sum + unit * item.quantity;
      }, 0),
    );

    const cacheKey = [
      destination.lcsId,
      weightGrams,
      Math.round(params.codAmount),
      shipmentType,
      originCityId,
    ].join(':');
    const cached = this.quoteCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.value;
    }

    try {
      const response = await this.client.getTariffDetails({
        packetWeight: weightGrams,
        shipmentType,
        originCityId,
        destinationCityId: destination.lcsId,
        codAmount: params.codAmount,
      });

      if (!isLcsSuccessStatus(response.status) || !response.packet_charges) {
        throw new ServiceUnavailableException(
          'Leopards Courier could not quote this shipment. Choose A TO Z Cargo or try again later.',
        );
      }

      const breakdown = this.sumCharges(response.packet_charges);
      const result: LcsQuoteResult = {
        destinationCityId: destination.lcsId,
        destinationCityName: destination.name,
        weightGrams,
        breakdown,
      };

      this.quoteCache.set(cacheKey, {
        value: result,
        expiresAt: Date.now() + this.cacheTtlMs(),
      });

      return result;
    } catch (error) {
      if (
        error instanceof BadRequestException ||
        error instanceof ServiceUnavailableException
      ) {
        throw error;
      }
      this.logger.warn(
        `LCS tariff failed: ${
          error instanceof Error ? error.message : 'unknown error'
        }`,
      );
      throw new ServiceUnavailableException(
        'Leopards Courier is temporarily unavailable. Choose A TO Z Cargo or try again later.',
      );
    }
  }

  private sumCharges(charges: LcsTariffCharges): LcsShippingBreakdown {
    const shipmentCharges = parseLcsAmount(charges.shipment_charges);
    const cashHandling = parseLcsAmount(charges.cash_handling);
    const insuranceCharges = parseLcsAmount(charges.insurance_charges);
    const gstAmount = parseLcsAmount(charges.gst_amount);
    const fuelSurchargeAmount = parseLcsAmount(charges.fuel_surcharge_amount);
    return {
      shipmentCharges,
      cashHandling,
      insuranceCharges,
      gstAmount,
      fuelSurchargeAmount,
      total: Number(
        (
          shipmentCharges +
          cashHandling +
          insuranceCharges +
          gstAmount +
          fuelSurchargeAmount
        ).toFixed(2),
      ),
    };
  }

  private cacheTtlMs(): number {
    return this.configService.get<number>('lcs.quoteCacheTtlMs') ?? 15 * 60 * 1000;
  }
}
