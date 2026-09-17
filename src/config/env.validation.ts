import { plainToInstance } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  Min,
  validateSync,
} from 'class-validator';

enum NodeEnv {
  Development = 'development',
  Production = 'production',
  Test = 'test',
}

class EnvironmentVariables {
  @IsEnum(NodeEnv)
  @IsOptional()
  NODE_ENV: NodeEnv = NodeEnv.Development;

  @IsInt()
  @Min(1)
  @Max(65535)
  @IsOptional()
  PORT: number = 3000;

  @IsString()
  @IsNotEmpty()
  DATABASE_URL!: string;

  @IsString()
  @IsOptional()
  DIRECT_URL?: string;

  @IsString()
  @IsOptional()
  API_PREFIX: string = 'api';

  @IsString()
  @IsOptional()
  APP_URL?: string;

  @IsString()
  @IsOptional()
  CORS_ORIGINS?: string;

  @IsString()
  @IsNotEmpty()
  JWT_ACCESS_SECRET!: string;

  @IsString()
  @IsNotEmpty()
  JWT_REFRESH_SECRET!: string;

  @IsString()
  @IsOptional()
  JWT_ACCESS_EXPIRES_IN?: string;

  @IsString()
  @IsOptional()
  JWT_REFRESH_EXPIRES_IN?: string;

  @IsString()
  @IsOptional()
  MAIL_HOST?: string;

  @IsString()
  @IsOptional()
  MAIL_PORT?: string;

  @IsString()
  @IsOptional()
  MAIL_USER?: string;

  @IsString()
  @IsOptional()
  MAIL_PASS?: string;

  @IsString()
  @IsOptional()
  MAIL_FROM?: string;

  @IsString()
  @IsOptional()
  RESEND_API_KEY?: string;

  @IsString()
  @IsOptional()
  EMAIL_FROM?: string;

  @IsString()
  @IsOptional()
  EMAIL_REPLY_TO?: string;

  @IsString()
  @IsOptional()
  FRONTEND_URL?: string;

  @IsString()
  @IsOptional()
  EMAIL_BRAND_PRIMARY?: string;

  @IsString()
  @IsOptional()
  EMAIL_BRAND_ACCENT?: string;

  @IsString()
  @IsOptional()
  EMAIL_BRAND_BACKGROUND?: string;

  @IsString()
  @IsOptional()
  EMAIL_BRAND_SURFACE?: string;

  @IsString()
  @IsOptional()
  EMAIL_BRAND_TEXT?: string;

  @IsString()
  @IsOptional()
  EMAIL_BRAND_MUTED?: string;

  @IsString()
  @IsOptional()
  EMAIL_BRAND_BORDER?: string;

  @IsString()
  @IsOptional()
  SWAGGER_ENABLED?: string;

  @IsString()
  @IsOptional()
  SWAGGER_TITLE?: string;

  @IsString()
  @IsOptional()
  SWAGGER_DESCRIPTION?: string;

  @IsString()
  @IsOptional()
  SWAGGER_VERSION?: string;

  @IsString()
  @IsOptional()
  SWAGGER_PATH?: string;

  @IsString()
  @IsOptional()
  UPLOAD_DIR?: string;

  @IsInt()
  @Min(1)
  @Max(50)
  @IsOptional()
  UPLOAD_MAX_FILE_SIZE_MB?: number;

  @IsString()
  @IsOptional()
  UPLOAD_PUBLIC_PATH?: string;

  @IsString()
  @IsOptional()
  SUPABASE_URL?: string;

  @IsString()
  @IsOptional()
  SUPABASE_SERVICE_ROLE_KEY?: string;

  @IsString()
  @IsOptional()
  SUPABASE_STORAGE_BUCKET?: string;

  @IsOptional()
  CHECKOUT_TAX_RATE?: number;

  @IsOptional()
  CHECKOUT_OTP_TTL_MINUTES?: number;

  @IsOptional()
  CHECKOUT_OTP_RESEND_COOLDOWN_SECONDS?: number;

  @IsOptional()
  CHECKOUT_OTP_MAX_ATTEMPTS?: number;

  @IsOptional()
  CHECKOUT_OTP_MAX_PER_HOUR?: number;

  @IsString()
  @IsOptional()
  CHECKOUT_OTP_PEPPER?: string;

  @IsString()
  @IsOptional()
  INVOICE_COMPANY_NAME?: string;

  @IsString()
  @IsOptional()
  INVOICE_COMPANY_ADDRESS?: string;

  @IsString()
  @IsOptional()
  INVOICE_COMPANY_CITY?: string;

  @IsString()
  @IsOptional()
  INVOICE_COMPANY_COUNTRY?: string;

  @IsString()
  @IsOptional()
  INVOICE_COMPANY_EMAIL?: string;

  @IsString()
  @IsOptional()
  INVOICE_COMPANY_PHONE?: string;

  @IsString()
  @IsOptional()
  INVOICE_COMPANY_TAX_ID?: string;

  @IsString()
  @IsOptional()
  TWILIO_ACCOUNT_SID?: string;

  @IsString()
  @IsOptional()
  TWILIO_AUTH_TOKEN?: string;

  @IsString()
  @IsOptional()
  TWILIO_FROM_NUMBER?: string;

  @IsString()
  @IsOptional()
  FCM_SERVER_KEY?: string;

  @IsString()
  @IsOptional()
  WHATSAPP_ACCESS_TOKEN?: string;

  @IsString()
  @IsOptional()
  WHATSAPP_PHONE_NUMBER_ID?: string;

  @IsString()
  @IsOptional()
  WHATSAPP_BUSINESS_ACCOUNT_ID?: string;

  @IsString()
  @IsOptional()
  WHATSAPP_WEBHOOK_VERIFY_TOKEN?: string;

  @IsString()
  @IsOptional()
  WHATSAPP_API_VERSION?: string;

  @IsString()
  @IsOptional()
  WHATSAPP_API_URL?: string;

  @IsString()
  @IsOptional()
  WHATSAPP_TEMPLATE_LANGUAGE?: string;

  @IsOptional()
  WHATSAPP_REQUEST_TIMEOUT_MS?: number;

  @IsOptional()
  WHATSAPP_MAX_RETRIES?: number;

  @IsString()
  @IsOptional()
  WHATSAPP_ORDER_CONFIRMATION_TEMPLATE?: string;

  @IsString()
  @IsOptional()
  WHATSAPP_ORDER_CONFIRMED_TEMPLATE?: string;

  @IsString()
  @IsOptional()
  WHATSAPP_SHIPMENT_TEMPLATE?: string;

  @IsString()
  @IsOptional()
  WHATSAPP_DELIVERED_TEMPLATE?: string;

  @IsString()
  @IsOptional()
  WHATSAPP_CANCELLED_TEMPLATE?: string;

  @IsString()
  @IsOptional()
  WHATSAPP_RETURNED_TEMPLATE?: string;

  @IsString()
  @IsOptional()
  WHATSAPP_TEST_TEMPLATE?: string;

  @IsString()
  @IsOptional()
  WHATSAPP_CHECKOUT_OTP_TEMPLATE?: string;

  @IsString()
  @IsOptional()
  WHATSAPP_ADMIN_NEW_ORDER_TEMPLATE?: string;

  @IsString()
  @IsOptional()
  OPENAI_API_KEY?: string;

  @IsString()
  @IsOptional()
  OPENAI_MODEL?: string;

  @IsOptional()
  OPENAI_HISTORY_LIMIT?: number;

  @IsString()
  @IsOptional()
  OPENAI_SYSTEM_PROMPT?: string;

  @IsString()
  @IsOptional()
  LCS_API_KEY?: string;

  @IsString()
  @IsOptional()
  LCS_API_PASSWORD?: string;

  @IsString()
  @IsOptional()
  LCS_API_BASE_URL?: string;

  @IsOptional()
  LCS_ORIGIN_CITY_ID?: number;

  @IsString()
  @IsOptional()
  LCS_SHIPMENT_TYPE?: string;

  @IsOptional()
  LCS_DEFAULT_WEIGHT_GRAMS?: number;

  @IsOptional()
  LCS_REQUEST_TIMEOUT_MS?: number;

  @IsOptional()
  LCS_QUOTE_CACHE_TTL_MS?: number;
}

export function validateEnv(config: Record<string, unknown>) {
  const validatedConfig = plainToInstance(EnvironmentVariables, config, {
    enableImplicitConversion: true,
  });

  const errors = validateSync(validatedConfig, {
    skipMissingProperties: false,
  });

  if (errors.length > 0) {
    const messages = errors
      .map((error) => Object.values(error.constraints ?? {}).join(', '))
      .join('; ');
    throw new Error(`Environment validation failed: ${messages}`);
  }

  return validatedConfig;
}
