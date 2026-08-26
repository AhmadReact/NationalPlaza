import { ConfigService } from '@nestjs/config';
import { WhatsAppMetaClient } from './whatsapp-meta.client';

describe('WhatsAppMetaClient', () => {
  const accessToken = 'EAAG-test-access-token';
  let client: WhatsAppMetaClient;
  let fetchMock: jest.Mock;

  const config: Record<string, string | number> = {
    'whatsapp.accessToken': accessToken,
    'whatsapp.phoneNumberId': '1234567890',
    'whatsapp.businessAccountId': 'waba-1',
    'whatsapp.apiVersion': 'v21.0',
    'whatsapp.apiUrl': 'https://graph.facebook.com',
    'whatsapp.requestTimeoutMs': 5000,
    'whatsapp.maxRetries': 1,
  };

  beforeEach(() => {
    fetchMock = jest.fn();
    global.fetch = fetchMock;
    client = new WhatsAppMetaClient({
      get: (key: string) => config[key],
    } as unknown as ConfigService);
  });

  afterEach(() => {
    jest.resetAllMocks();
  });

  it('builds a Cloud API text message request', () => {
    expect(client.buildTextMessage('923001234567', 'Hello')).toEqual({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: '923001234567',
      type: 'text',
      text: { preview_url: false, body: 'Hello' },
    });
  });

  it('builds a Cloud API template message request', () => {
    expect(
      client.buildTemplateMessage(
        '923001234567',
        'order_confirmation',
        'en_US',
        ['Ali', 'ORD-1', 'Rs. 1,500', '2026-08-14'],
      ),
    ).toEqual({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: '923001234567',
      type: 'template',
      template: {
        name: 'order_confirmation',
        language: { code: 'en_US' },
        components: [
          {
            type: 'body',
            parameters: [
              { type: 'text', text: 'Ali' },
              { type: 'text', text: 'ORD-1' },
              { type: 'text', text: 'Rs. 1,500' },
              { type: 'text', text: '2026-08-14' },
            ],
          },
        ],
      },
    });
  });

  it('adds a View Order URL button when a dynamic suffix is provided', () => {
    expect(
      client.buildTemplateMessage(
        '923001234567',
        'order_placed',
        'en_US',
        ['Ali', 'ORD-1'],
        '11111111-1111-1111-1111-111111111111',
      ),
    ).toEqual({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: '923001234567',
      type: 'template',
      template: {
        name: 'order_placed',
        language: { code: 'en_US' },
        components: [
          {
            type: 'body',
            parameters: [
              { type: 'text', text: 'Ali' },
              { type: 'text', text: 'ORD-1' },
            ],
          },
          {
            type: 'button',
            sub_type: 'url',
            index: '0',
            parameters: [
              {
                type: 'text',
                text: '11111111-1111-1111-1111-111111111111',
              },
            ],
          },
        ],
      },
    });
  });

  it('builds a Cloud API authentication OTP template request', () => {
    expect(
      client.buildAuthenticationOtpMessage(
        '923001234567',
        'checkout_otp',
        'en_US',
        '482913',
      ),
    ).toEqual({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: '923001234567',
      type: 'template',
      template: {
        name: 'checkout_otp',
        language: { code: 'en_US' },
        components: [
          {
            type: 'body',
            parameters: [{ type: 'text', text: '482913' }],
          },
          {
            type: 'button',
            sub_type: 'url',
            index: '0',
            parameters: [{ type: 'text', text: '482913' }],
          },
        ],
      },
    });
  });

  it('posts to the Meta messages endpoint and returns the message id', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      text: async () =>
        JSON.stringify({
          messages: [{ id: 'wamid.HBgMOTIzMDAxMjM0NTY3FQIAERgS' }],
        }),
    });

    const result = await client.sendMessage(
      client.buildTextMessage('923001234567', 'Hello'),
    );

    expect(result).toEqual({
      success: true,
      messageId: 'wamid.HBgMOTIzMDAxMjM0NTY3FQIAERgS',
      waId: undefined,
      messageStatus: undefined,
      statusCode: 200,
      retryable: false,
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://graph.facebook.com/v21.0/1234567890/messages');
    expect(init.method).toBe('POST');
    expect(init.headers.Authorization).toBe(`Bearer ${accessToken}`);
    expect(init.headers['Content-Type']).toBe('application/json');
    expect(JSON.parse(init.body)).toEqual({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: '923001234567',
      type: 'text',
      text: { preview_url: false, body: 'Hello' },
    });
  });

  it('maps Meta API failures without retrying non-retryable errors', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 401,
      text: async () =>
        JSON.stringify({
          error: { message: 'Invalid OAuth access token', code: 190 },
        }),
    });

    const result = await client.sendMessage(
      client.buildTextMessage('923001234567', 'Hello'),
    );

    expect(result.success).toBe(false);
    expect(result.retryable).toBe(false);
    expect(result.statusCode).toBe(401);
    expect(result.error).toContain('Invalid OAuth access token');
    expect(result.error).not.toContain(accessToken);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('treats 429 and 500 as retryable', async () => {
    config['whatsapp.maxRetries'] = 2;
    client = new WhatsAppMetaClient({
      get: (key: string) => config[key],
    } as unknown as ConfigService);

    fetchMock
      .mockResolvedValueOnce({
        ok: false,
        status: 429,
        text: async () =>
          JSON.stringify({ error: { message: 'Too many requests' } }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 500,
        text: async () =>
          JSON.stringify({ error: { message: 'Meta unavailable' } }),
      });

    const sleep = jest
      .spyOn(client as unknown as { sleep(ms: number): Promise<void> }, 'sleep')
      .mockResolvedValue(undefined);

    const result = await client.sendMessage(
      client.buildTextMessage('923001234567', 'Hello'),
    );

    expect(result.success).toBe(false);
    expect(result.retryable).toBe(true);
    expect(result.statusCode).toBe(500);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalled();
    config['whatsapp.maxRetries'] = 1;
  });
});
