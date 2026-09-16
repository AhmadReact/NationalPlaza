import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  LcsCitiesApiResponse,
  LcsTariffApiResponse,
} from './lcs.types';

@Injectable()
export class LcsClient {
  private readonly logger = new Logger(LcsClient.name);

  constructor(private readonly configService: ConfigService) {}

  isConfigured(): boolean {
    return Boolean(this.apiKey && this.apiPassword);
  }

  async getAllCities(): Promise<LcsCitiesApiResponse> {
    return this.getJson<LcsCitiesApiResponse>('getAllCities/format/json/', {});
  }

  async getTariffDetails(params: {
    packetWeight: number;
    shipmentType: string;
    originCityId: number;
    destinationCityId: number;
    codAmount: number;
  }): Promise<LcsTariffApiResponse> {
    return this.getJson<LcsTariffApiResponse>('getTariffDetails/format/json/', {
      packet_weight: String(params.packetWeight),
      shipment_type: params.shipmentType,
      origin_city: String(params.originCityId),
      destination_city: String(params.destinationCityId),
      cod_amount: String(Math.round(params.codAmount)),
    });
  }

  private get apiKey(): string {
    return this.configService.get<string>('lcs.apiKey')?.trim() ?? '';
  }

  private get apiPassword(): string {
    return this.configService.get<string>('lcs.apiPassword')?.trim() ?? '';
  }

  private get baseUrl(): string {
    const url =
      this.configService.get<string>('lcs.apiBaseUrl')?.trim() ||
      'https://merchantapi.leopardscourier.com/api';
    return url.replace(/\/+$/, '');
  }

  private get timeoutMs(): number {
    return this.configService.get<number>('lcs.requestTimeoutMs') ?? 15000;
  }

  private async getJson<T>(
    path: string,
    extraQuery: Record<string, string>,
  ): Promise<T> {
    if (!this.isConfigured()) {
      throw new Error('LCS API credentials are not configured');
    }

    const url = new URL(`${this.baseUrl}/${path.replace(/^\/+/, '')}`);
    url.searchParams.set('api_key', this.apiKey);
    url.searchParams.set('api_password', this.apiPassword);
    for (const [key, value] of Object.entries(extraQuery)) {
      url.searchParams.set(key, value);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await fetch(url, {
        method: 'GET',
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });
      if (!response.ok) {
        throw new Error(`LCS ${path} failed with HTTP ${response.status}`);
      }
      return (await response.json()) as T;
    } catch (error) {
      this.logger.warn(
        `LCS ${path} request failed: ${
          error instanceof Error ? error.message : 'unknown error'
        }`,
      );
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }
}
