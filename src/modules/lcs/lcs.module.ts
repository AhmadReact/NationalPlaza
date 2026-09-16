import { Module } from '@nestjs/common';
import { LcsCitiesScheduler } from './lcs-cities.scheduler';
import { LcsCitiesService } from './lcs-cities.service';
import { LcsClient } from './lcs.client';
import { LcsController } from './lcs.controller';
import { LcsQuoteService } from './lcs-quote.service';
import { LcsCityRepository } from './repositories/lcs-city.repository';

@Module({
  controllers: [LcsController],
  providers: [
    LcsClient,
    LcsCityRepository,
    LcsCitiesService,
    LcsQuoteService,
    LcsCitiesScheduler,
  ],
  exports: [LcsQuoteService, LcsCitiesService],
})
export class LcsModule {}
