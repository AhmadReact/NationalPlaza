/**
 * Renders `{{variable}}` placeholders in notification templates.
 * Unknown keys are replaced with an empty string.
 */
export function renderTemplate(
  template: string,
  data: Record<string, unknown> = {},
): string {
  return template.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_match, key: string) => {
    const value = data[key];
    if (value === null || value === undefined) {
      return '';
    }
    return String(value);
  });
}

export function extractTemplateVariables(template: string): string[] {
  const matches = template.matchAll(/\{\{\s*([\w.]+)\s*\}\}/g);
  return [...new Set([...matches].map((m) => m[1]))];
}
