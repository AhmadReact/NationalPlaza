const MAX_TEMPLATE_PARAM_LENGTH = 1024;
const MAX_ERROR_LENGTH = 1000;

export function sanitizeTemplateParam(
  value: string | number | null | undefined,
): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const cleaned = raw
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_TEMPLATE_PARAM_LENGTH);

  return cleaned.length > 0 ? cleaned : '-';
}

export function sanitizeErrorMessage(
  message: string,
  accessToken?: string | null,
): string {
  let sanitized = message.replace(/Bearer\s+\S+/gi, 'Bearer [REDACTED]');

  if (accessToken && accessToken.length > 0) {
    sanitized = sanitized.split(accessToken).join('[REDACTED]');
  }

  sanitized = sanitized.replace(
    /access[_-]?token=([^&\s]+)/gi,
    'access_token=[REDACTED]',
  );

  return sanitized.slice(0, MAX_ERROR_LENGTH);
}

export function formatOrderTotal(total: string | number): string {
  const amount = typeof total === 'number' ? total : Number(total);
  if (!Number.isFinite(amount)) {
    return sanitizeTemplateParam(total);
  }
  return amount.toLocaleString('en-PK', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}

export function formatOrderDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}
