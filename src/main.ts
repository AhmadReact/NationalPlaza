import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { existsSync, mkdirSync } from 'fs';
import { resolve } from 'path';
import { AppModule } from './app.module';
import { AppLoggerService } from './common/logger/app-logger.service';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bufferLogs: true,
  });

  const configService = app.get(ConfigService);
  const logger = await app.resolve(AppLoggerService);
  logger.setContext('Bootstrap');
  app.useLogger(logger);

  const apiPrefix = configService.getOrThrow<string>('apiPrefix');
  const port = configService.getOrThrow<number>('port');
  const swaggerEnabled = configService.get<boolean>('swagger.enabled') ?? true;

  const uploadDir = resolve(
    process.cwd(),
    configService.get<string>('upload.dir') ?? 'uploads',
  );
  const uploadPublicPath = (
    configService.get<string>('upload.publicPath') ?? '/uploads'
  ).replace(/\/$/, '');

  if (!existsSync(uploadDir)) {
    mkdirSync(uploadDir, { recursive: true });
  }

  app.useStaticAssets(uploadDir, {
    prefix: `${uploadPublicPath}/`,
  });

  app.setGlobalPrefix(apiPrefix);

  const corsOrigins = configService.get<string[]>('corsOrigins') ?? [
    'http://localhost:3000',
    'http://localhost:3001',
    'https://national-plaza.vercel.app',
    'https://nationaleshop.com',
    'https://www.nationaleshop.com',
  ];
  const alwaysAllowedOrigin = [
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/,
    /^https:\/\/national-plaza(?:-[\w-]+)?\.vercel\.app$/,
    /^https:\/\/(?:www\.)?nationaleshop\.com$/,
  ];

  const originAllowed = (origin: string): boolean => {
    if (corsOrigins.includes('*') || corsOrigins.includes(origin)) {
      return true;
    }

    if (alwaysAllowedOrigin.some((pattern) => pattern.test(origin))) {
      return true;
    }

    return corsOrigins.some((allowed) => {
      if (!allowed.includes('*')) {
        return false;
      }

      const pattern = allowed
        .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
        .replace(/\\\*/g, '.*');
      return new RegExp(`^${pattern}$`).test(origin);
    });
  };

  app.enableCors({
    origin: (origin, callback) => {
      if (!origin) {
        callback(null, true);
        return;
      }

      callback(null, originAllowed(origin));
    },
    credentials: true,
    methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Accept'],
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );

  app.enableShutdownHooks();

  if (swaggerEnabled) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle(configService.getOrThrow<string>('swagger.title'))
      .setDescription(configService.getOrThrow<string>('swagger.description'))
      .setVersion(configService.getOrThrow<string>('swagger.version'))
      .addBearerAuth()
      .build();

    const document = SwaggerModule.createDocument(app, swaggerConfig);
    const swaggerPath = configService.getOrThrow<string>('swagger.path');
    SwaggerModule.setup(swaggerPath, app, document, {
      swaggerOptions: {
        persistAuthorization: true,
      },
    });

    logger.log(`Swagger docs available at /${swaggerPath}`);
  }

  await app.listen(port);
  logger.log(`Application running on http://localhost:${port}/${apiPrefix}`);
  logger.log(
    `Uploaded files served at http://localhost:${port}${uploadPublicPath}`,
  );
}

void bootstrap();
