export default () => ({
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port: parseInt(process.env.PORT ?? '3000', 10),
  apiPrefix: process.env.API_PREFIX ?? 'api',
  appUrl: process.env.APP_URL ?? 'http://localhost:3000',
  corsOrigins: (
    process.env.CORS_ORIGINS ??
    'http://localhost:3000,http://localhost:3001,https://national-plaza.vercel.app,https://nationaleshop.com,https://www.nationaleshop.com'
  )
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  database: {
    url: process.env.DATABASE_URL,
    directUrl: process.env.DIRECT_URL,
  },
  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET,
    refreshSecret: process.env.JWT_REFRESH_SECRET,
    accessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN ?? '30d',
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN ?? '30d',
  },
  auth: {
    bcryptSaltRounds: parseInt(process.env.BCRYPT_SALT_ROUNDS ?? '12', 10),
    emailVerificationExpiresHours: parseInt(
      process.env.EMAIL_VERIFICATION_EXPIRES_HOURS ?? '24',
      10,
    ),
    passwordResetExpiresHours: parseInt(
      process.env.PASSWORD_RESET_EXPIRES_HOURS ?? '1',
      10,
    ),
  },
  mail: {
    host: process.env.MAIL_HOST,
    port: parseInt(process.env.MAIL_PORT ?? '587', 10),
    user: process.env.MAIL_USER,
    pass: process.env.MAIL_PASS,
    from: process.env.MAIL_FROM ?? 'noreply@example.com',
  },
  email: {
    resendApiKey: process.env.RESEND_API_KEY,
    from:
      process.env.EMAIL_FROM ??
      process.env.MAIL_FROM ??
      'National Electronics <orders@example.com>',
    replyTo: process.env.EMAIL_REPLY_TO,
    frontendUrl: (process.env.FRONTEND_URL ?? 'http://localhost:3001').replace(
      /\/$/,
      '',
    ),
    brand: {
      name: 'National Electronics',
      country: process.env.INVOICE_COMPANY_COUNTRY ?? 'Pakistan',
      supportPhone: process.env.INVOICE_COMPANY_PHONE ?? '',
      primaryColor: process.env.EMAIL_BRAND_PRIMARY ?? '#1B365D',
      accentColor: process.env.EMAIL_BRAND_ACCENT ?? '#0F766E',
      backgroundColor: process.env.EMAIL_BRAND_BACKGROUND ?? '#F4F6F8',
      surfaceColor: process.env.EMAIL_BRAND_SURFACE ?? '#FFFFFF',
      textColor: process.env.EMAIL_BRAND_TEXT ?? '#1F2937',
      mutedColor: process.env.EMAIL_BRAND_MUTED ?? '#6B7280',
      borderColor: process.env.EMAIL_BRAND_BORDER ?? '#E5E7EB',
    },
  },
  swagger: {
    enabled: process.env.SWAGGER_ENABLED !== 'false',
    title: process.env.SWAGGER_TITLE ?? 'API Documentation',
    description:
      process.env.SWAGGER_DESCRIPTION ??
      'NestJS API with Prisma & Supabase PostgreSQL',
    version: process.env.SWAGGER_VERSION ?? '1.0',
    path: process.env.SWAGGER_PATH ?? 'docs',
  },
  upload: {
    dir: process.env.UPLOAD_DIR ?? 'uploads',
    maxFileSizeMb: parseInt(process.env.UPLOAD_MAX_FILE_SIZE_MB ?? '5', 10),
    publicPath: process.env.UPLOAD_PUBLIC_PATH ?? '/uploads',
  },
  supabase: {
    url: process.env.SUPABASE_URL,
    serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
    storageBucket: process.env.SUPABASE_STORAGE_BUCKET ?? 'product-images',
  },
  checkout: {
    taxRate: parseFloat(process.env.CHECKOUT_TAX_RATE ?? '0.08'),
    otpTtlMinutes: parseInt(process.env.CHECKOUT_OTP_TTL_MINUTES ?? '5', 10),
    otpResendCooldownSeconds: parseInt(
      process.env.CHECKOUT_OTP_RESEND_COOLDOWN_SECONDS ?? '60',
      10,
    ),
    otpMaxAttempts: parseInt(process.env.CHECKOUT_OTP_MAX_ATTEMPTS ?? '5', 10),
    otpMaxPerHour: parseInt(process.env.CHECKOUT_OTP_MAX_PER_HOUR ?? '8', 10),
    otpPepper: process.env.CHECKOUT_OTP_PEPPER,
  },
  invoice: {
    companyName: process.env.INVOICE_COMPANY_NAME ?? 'Electronics Store',
    companyAddress:
      process.env.INVOICE_COMPANY_ADDRESS ?? '123 Commerce St, Suite 100',
    companyCity: process.env.INVOICE_COMPANY_CITY ?? 'New York, NY 10001',
    companyCountry: process.env.INVOICE_COMPANY_COUNTRY ?? 'United States',
    companyEmail:
      process.env.INVOICE_COMPANY_EMAIL ??
      process.env.MAIL_FROM ??
      'noreply@example.com',
    companyPhone: process.env.INVOICE_COMPANY_PHONE ?? '+1 (555) 010-2000',
    companyTaxId: process.env.INVOICE_COMPANY_TAX_ID ?? '',
  },
  sms: {
    twilioAccountSid: process.env.TWILIO_ACCOUNT_SID,
    twilioAuthToken: process.env.TWILIO_AUTH_TOKEN,
    twilioFromNumber: process.env.TWILIO_FROM_NUMBER,
  },
  push: {
    fcmServerKey: process.env.FCM_SERVER_KEY,
  },
  whatsapp: {
    accessToken: process.env.WHATSAPP_ACCESS_TOKEN,
    phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID,
    businessAccountId: process.env.WHATSAPP_BUSINESS_ACCOUNT_ID,
    webhookVerifyToken: process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN,
    apiVersion: process.env.WHATSAPP_API_VERSION ?? 'v21.0',
    apiUrl: process.env.WHATSAPP_API_URL ?? 'https://graph.facebook.com',
    templateLanguage: process.env.WHATSAPP_TEMPLATE_LANGUAGE ?? 'en_US',
    requestTimeoutMs: parseInt(
      process.env.WHATSAPP_REQUEST_TIMEOUT_MS ?? '10000',
      10,
    ),
    maxRetries: parseInt(process.env.WHATSAPP_MAX_RETRIES ?? '3', 10),
    testTemplate: process.env.WHATSAPP_TEST_TEMPLATE ?? 'hello_world',
    templates: {
      orderPlaced: process.env.WHATSAPP_ORDER_CONFIRMATION_TEMPLATE ?? '',
      orderConfirmed: process.env.WHATSAPP_ORDER_CONFIRMED_TEMPLATE ?? '',
      shipment: process.env.WHATSAPP_SHIPMENT_TEMPLATE ?? '',
      delivered: process.env.WHATSAPP_DELIVERED_TEMPLATE ?? '',
      cancelled: process.env.WHATSAPP_CANCELLED_TEMPLATE ?? '',
      returned: process.env.WHATSAPP_RETURNED_TEMPLATE ?? '',
      checkoutOtp: process.env.WHATSAPP_CHECKOUT_OTP_TEMPLATE ?? '',
      adminNewOrder: process.env.WHATSAPP_ADMIN_NEW_ORDER_TEMPLATE ?? '',
    },
  },
  openai: {
    apiKey: process.env.OPENAI_API_KEY,
    model: process.env.OPENAI_MODEL ?? 'gpt-4.1-mini',
    historyLimit: parseInt(process.env.OPENAI_HISTORY_LIMIT ?? '20', 10),
    systemPrompt:
      process.env.OPENAI_SYSTEM_PROMPT ??
      'You are a helpful electronics store sales assistant. Help customers find products, compare options, check stock, and answer shopping questions. Be concise, friendly, and practical. When recommending products, call the product_search tool with budget, category, brand, and keywords as available. Base recommendations on tool results rather than inventing catalog items.',
  },
  lcs: {
    apiKey: process.env.LCS_API_KEY,
    apiPassword: process.env.LCS_API_PASSWORD,
    apiBaseUrl:
      process.env.LCS_API_BASE_URL ??
      'https://merchantapi.leopardscourier.com/api',
    originCityId: process.env.LCS_ORIGIN_CITY_ID
      ? parseInt(process.env.LCS_ORIGIN_CITY_ID, 10)
      : undefined,
    shipmentType: process.env.LCS_SHIPMENT_TYPE ?? 'OVERNIGHT',
    defaultWeightGrams: parseInt(process.env.LCS_DEFAULT_WEIGHT_GRAMS ?? '500', 10),
    requestTimeoutMs: parseInt(process.env.LCS_REQUEST_TIMEOUT_MS ?? '15000', 10),
    quoteCacheTtlMs: parseInt(process.env.LCS_QUOTE_CACHE_TTL_MS ?? '900000', 10),
  },
});
