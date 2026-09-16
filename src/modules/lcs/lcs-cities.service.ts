import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { LcsCity, Prisma } from '../../generated/prisma/client';
import { LcsClient } from './lcs.client';
import {
  canonicalCityName,
  isLcsSuccessStatus,
} from './lcs-city.util';
import { LcsCityApiItem } from './lcs.types';
import { LcsCityRepository } from './repositories/lcs-city.repository';

const CITY_TTL_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class LcsCitiesService {
  private readonly logger = new Logger(LcsCitiesService.name);
  private refreshInFlight: Promise<void> | null = null;

  constructor(
    private readonly client: LcsClient,
    private readonly repository: LcsCityRepository,
  ) {}

  async ensureFresh(): Promise<void> {
    if (!this.client.isConfigured()) {
      return;
    }

    const count = await this.repository.count();
    const latest = count > 0 ? await this.repository.latestSyncedAt() : null;
    const stale =
      count === 0 ||
      !latest ||
      Date.now() - latest.syncedAt.getTime() > CITY_TTL_MS;

    if (!stale) {
      return;
    }

    await this.sync();
  }

  async sync(): Promise<number> {
    if (this.refreshInFlight) {
      await this.refreshInFlight;
      return this.repository.count();
    }

    this.refreshInFlight = this.refreshCities();
    try {
      await this.refreshInFlight;
      return this.repository.count();
    } finally {
      this.refreshInFlight = null;
    }
  }

  async matchDestination(cityName: string): Promise<LcsCity> {
    await this.ensureFresh();

    const needle = canonicalCityName(cityName);
    if (!needle) {
      throw new BadRequestException(
        'Destination city is required for LCS shipping',
      );
    }

    const exact = await this.repository.findDestinationByNormalizedName(needle);
    if (exact.length === 1) {
      return exact[0];
    }
    if (exact.length > 1) {
      throw new BadRequestException(
        `Multiple LCS cities match "${cityName}". Try a more specific name.`,
      );
    }

    const partial = await this.repository.findDestinationsContaining(needle);
    if (partial.length === 1) {
      return partial[0];
    }
    if (partial.length > 1) {
      const names = partial.map((city) => city.name).join(', ');
      throw new BadRequestException(
        `Ambiguous city "${cityName}". Closest LCS cities: ${names}`,
      );
    }

    throw new BadRequestException(
      `Leopards Courier does not deliver to "${cityName}". Choose A TO Z Cargo or another serviceable city.`,
    );
  }

  private async refreshCities(): Promise<void> {
    const response = await this.client.getAllCities();
    if (!isLcsSuccessStatus(response.status) || !response.city_list?.length) {
      throw new Error('LCS getAllCities returned an empty or failed response');
    }

    const syncedAt = new Date();
    const rows: Prisma.LcsCityCreateManyInput[] = response.city_list.map(
      (city) => this.toRow(city, syncedAt),
    );

    await this.repository.replaceAll(rows);
    this.logger.log(`Synced ${rows.length} LCS cities`);
  }

  private toRow(
    city: LcsCityApiItem,
    syncedAt: Date,
  ): Prisma.LcsCityCreateManyInput {
    const name = String(city.name ?? '').trim();
    return {
      id: randomUUID(),
      lcsId: Number(city.id),
      name,
      nameNormalized: canonicalCityName(name),
      allowAsOrigin: this.toBoolean(city.allow_as_origin),
      allowAsDestination: this.toBoolean(city.allow_as_destination),
      shipmentTypes: Array.isArray(city.shipment_type)
        ? city.shipment_type.map((type) => String(type).trim()).filter(Boolean)
        : [],
      syncedAt,
    };
  }

  private toBoolean(value: boolean | string | undefined): boolean {
    return value === true || value === 'true' || value === '1';
  }
}
