import { Module } from '@nestjs/common';
import { ProductsModule } from '../products/products.module';
import { UsersModule } from '../users/users.module';
import { AddressesController } from './addresses.controller';
import { AddressesService } from './addresses.service';
import { PreferencesController } from './preferences.controller';
import { PreferencesService } from './preferences.service';
import { ProfileController } from './profile.controller';
import { ProfileService } from './profile.service';
import { RecentlyViewedController } from './recently-viewed.controller';
import { RecentlyViewedService } from './recently-viewed.service';
import { AddressRepository } from './repositories/address.repository';
import { PreferenceRepository } from './repositories/preference.repository';
import { RecentlyViewedRepository } from './repositories/recently-viewed.repository';
import { WishlistRepository } from './repositories/wishlist.repository';
import { WishlistController } from './wishlist.controller';
import { WishlistService } from './wishlist.service';

@Module({
  imports: [UsersModule, ProductsModule],
  controllers: [
    ProfileController,
    AddressesController,
    WishlistController,
    RecentlyViewedController,
    PreferencesController,
  ],
  providers: [
    ProfileService,
    AddressesService,
    WishlistService,
    RecentlyViewedService,
    PreferencesService,
    AddressRepository,
    WishlistRepository,
    RecentlyViewedRepository,
    PreferenceRepository,
  ],
  exports: [
    ProfileService,
    AddressesService,
    WishlistService,
    RecentlyViewedService,
    PreferencesService,
    AddressRepository,
  ],
})
export class CustomerModule {}
