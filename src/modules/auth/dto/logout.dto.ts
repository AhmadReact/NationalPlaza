import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

export class LogoutDto {
  @ApiPropertyOptional({
    description: 'Specific refresh token to revoke. Omitting revokes all.',
  })
  @IsOptional()
  @IsString()
  refreshToken?: string;
}
