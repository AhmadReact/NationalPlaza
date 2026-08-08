import { ConsoleLogger, Injectable, LogLevel, Scope } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable({ scope: Scope.TRANSIENT })
export class AppLoggerService extends ConsoleLogger {
  constructor(private readonly configService: ConfigService) {
    super();
    this.setLogLevels(this.resolveLogLevels());
  }

  private resolveLogLevels(): LogLevel[] {
    const nodeEnv = this.configService.get<string>('nodeEnv') ?? 'development';

    if (nodeEnv === 'production') {
      return ['error', 'warn', 'log'];
    }

    if (nodeEnv === 'test') {
      return ['error', 'warn'];
    }

    return ['error', 'warn', 'log', 'debug', 'verbose'];
  }
}
