const MAX_ERROR_LENGTH = 1000;

export function sanitizeErrorMessage(
  message: string,
  apiKey?: string | null,
): string {
  let sanitized = message.replace(/Bearer\s+\S+/gi, 'Bearer [REDACTED]');

  if (apiKey && apiKey.length > 0) {
    sanitized = sanitized.split(apiKey).join('[REDACTED]');
  }

  sanitized = sanitized.replace(/re_[A-Za-z0-9_]+/g, '[REDACTED]');

  return sanitized.slice(0, MAX_ERROR_LENGTH);
}
