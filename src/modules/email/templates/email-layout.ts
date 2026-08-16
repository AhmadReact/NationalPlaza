import { EmailBrand } from '../email.types';
import { escapeHtml } from './format';

export function wrapEmailLayout(params: {
  brand: EmailBrand;
  preheader?: string;
  eyebrow?: string;
  heading: string;
  introHtml: string;
  bodyHtml: string;
  cta?: { label: string; url: string };
}): string {
  const { brand, heading, introHtml, bodyHtml } = params;
  const preheader = escapeHtml(params.preheader ?? '');
  const eyebrow = params.eyebrow ? escapeHtml(params.eyebrow) : '';
  const cta = params.cta;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="X-UA-Compatible" content="IE=edge">
  <title>${escapeHtml(heading)}</title>
</head>
<body style="margin:0;padding:0;background-color:${brand.backgroundColor};color:${brand.textColor};font-family:Arial,Helvetica,sans-serif;">
  <div style="display:none;max-height:0;overflow:hidden;mso-hide:all;">${preheader}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${brand.backgroundColor};padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:600px;max-width:600px;background-color:${brand.surfaceColor};border:1px solid ${brand.borderColor};">
          <tr>
            <td style="background-color:${brand.primaryColor};padding:20px 28px;color:#ffffff;font-size:18px;font-weight:bold;letter-spacing:0.4px;">
              ${escapeHtml(brand.name)}
            </td>
          </tr>
          <tr>
            <td style="padding:28px 28px 8px 28px;">
              ${eyebrow ? `<p style="margin:0 0 8px 0;color:${brand.accentColor};font-size:12px;font-weight:bold;letter-spacing:1px;text-transform:uppercase;">${eyebrow}</p>` : ''}
              <h1 style="margin:0 0 12px 0;font-size:24px;line-height:1.3;color:${brand.primaryColor};">${escapeHtml(heading)}</h1>
              ${introHtml}
            </td>
          </tr>
          <tr>
            <td style="padding:8px 28px 28px 28px;">
              ${bodyHtml}
              ${cta ? renderCta(cta, brand) : ''}
            </td>
          </tr>
          <tr>
            <td style="padding:20px 28px;border-top:1px solid ${brand.borderColor};background-color:${brand.backgroundColor};color:${brand.mutedColor};font-size:13px;line-height:1.6;">
              <p style="margin:0 0 8px 0;"><strong style="color:${brand.textColor};">Need help?</strong></p>
              <p style="margin:0;">${escapeHtml(brand.supportEmail)}${brand.supportPhone ? `<br>${escapeHtml(brand.supportPhone)}` : ''}</p>
              <p style="margin:16px 0 0 0;">${escapeHtml(brand.name)}<br>${escapeHtml(brand.country)}</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function renderCta(
  cta: { label: string; url: string },
  brand: EmailBrand,
): string {
  return `
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0 8px 0;">
                <tr>
                  <td style="background-color:${brand.accentColor};border-radius:4px;">
                    <a href="${escapeHtml(cta.url)}" style="display:inline-block;padding:12px 22px;color:#ffffff;text-decoration:none;font-size:14px;font-weight:bold;">${escapeHtml(cta.label)}</a>
                  </td>
                </tr>
              </table>`;
}

export function sectionHeading(title: string, brand: EmailBrand): string {
  return `<p style="margin:24px 0 10px 0;padding-bottom:6px;border-bottom:1px solid ${brand.borderColor};color:${brand.primaryColor};font-size:13px;font-weight:bold;letter-spacing:0.8px;text-transform:uppercase;">${escapeHtml(title)}</p>`;
}

export function kvRow(label: string, value: string, brand: EmailBrand): string {
  return `<tr>
    <td style="padding:6px 0;color:${brand.mutedColor};font-size:14px;">${escapeHtml(label)}</td>
    <td style="padding:6px 0;color:${brand.textColor};font-size:14px;text-align:right;font-weight:bold;">${escapeHtml(value)}</td>
  </tr>`;
}
