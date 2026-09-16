import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { LcsCitiesService } from './lcs-cities.service';
import { LcsClient } from './lcs.client';

@Injectable()
export class LcsCitiesScheduler implements OnModuleInit {
  private readonly logger = new Logger(LcsCitiesScheduler.name);

  constructor(
    private readonly client: LcsClient,
    private readonly citiesService: LcsCitiesService,
  ) {}

  onModuleInit(): void {
    if (!this.client.isConfigured()) {
      return;
    }
    void this.citiesService.ensureFresh().catch((error) => {
      this.logger.warn(
        `Initial LCS city sync failed: ${
          error instanceof Error ? error.message : 'unknown error'
        }`,
      );
    });
  }

  @Cron('0 3 * * *', { timeZone: 'Asia/Karachi' })
  async refreshDaily(): Promise<void> {
    if (!this.client.isConfigured()) {
      return;
    }
    try {
      const count = await this.citiesService.sync();
      this.logger.log(`Daily LCS city sync stored ${count} cities`);
    } catch (error) {
      this.logger.warn(
        `Daily LCS city sync failed: ${
          error instanceof Error ? error.message : 'unknown error'
        }`,
      );
    }
  }
}
