import { afterEach, describe, expect, it, vi } from 'vitest';

import { ALL, POST } from 'starpod/src/pages/api/contact';

type ApiContext = Parameters<typeof POST>[0];

function postContext(body: FormData | string): ApiContext {
  const request = new Request('http://localhost/api/contact', {
    method: 'POST',
    body
  });
  return { request } as ApiContext;
}

function validForm(): FormData {
  const form = new FormData();
  form.set('name', 'Test Person');
  form.set('email', 'test@example.com');
  form.set('message', 'Hello!');
  return form;
}

describe('contact API', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('returns structured JSON 400 when fields are missing', async () => {
    const form = new FormData();
    form.set('name', 'Only Name');

    const response = await POST(postContext(form));
    expect(response.status).toBe(400);
    expect(response.headers.get('Content-Type')).toContain('application/json');

    const body = await response.json();
    expect(body.error.code).toBe('missing_fields');
    expect(body.error.message).toContain('email');
    expect(body.error.message).toContain('message');
    expect(body.error.hint).toBeTruthy();
  });

  it('returns structured JSON 500 when the webhook is not configured', async () => {
    const response = await POST(postContext(validForm()));

    expect(response.status).toBe(500);
    const body = await response.json();
    expect(body.error.code).toBe('not_configured');
  });

  it('returns structured JSON 502 when delivery fails', async () => {
    vi.stubEnv('DISCORD_WEBHOOK', 'https://discord.example.com/webhook');
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('nope', { status: 500 }))
    );

    const response = await POST(postContext(validForm()));

    expect(response.status).toBe(502);
    const body = await response.json();
    expect(body.error.code).toBe('delivery_failed');
    expect(body.error.hint).toBeTruthy();
  });

  it('returns JSON success when delivery works', async () => {
    vi.stubEnv('DISCORD_WEBHOOK', 'https://discord.example.com/webhook');
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response('ok', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const response = await POST(postContext(validForm()));

    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toContain('application/json');
    const body = await response.json();
    expect(body.message).toContain('Thanks');
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  describe('spam screening', () => {
    function deliverable() {
      vi.stubEnv('DISCORD_WEBHOOK', 'https://discord.example.com/webhook');
      const fetchMock = vi
        .fn()
        .mockResolvedValue(new Response('ok', { status: 200 }));
      vi.stubGlobal('fetch', fetchMock);
      return fetchMock;
    }

    function submit(fields: Record<string, string>) {
      const form = validForm();
      for (const [key, value] of Object.entries(fields)) form.set(key, value);
      return POST(postContext(form));
    }

    it.each([
      [
        'fills the hidden field without running the script',
        { subject: 'Buy now' }
      ],
      ['submits faster than a person can type', { elapsed_ms: '150' }],
      ['sends an elapsed time no form script writes', { elapsed_ms: 'soon' }],
      ['puts a link in the name', { name: 'Cheap SEO https://spam.example' }],
      [
        'writes link markup',
        { message: 'Great <a href="https://spam.example">deal</a>' }
      ],
      [
        'writes BBCode links',
        { message: '[url=https://spam.example]deal[/url]' }
      ]
    ])('looks delivered but sends nothing when a bot %s', async (_, fields) => {
      const fetchMock = deliverable();

      const response = await submit(fields);

      expect(response.status).toBe(200);
      expect((await response.json()).message).toContain('Thanks');
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it.each([
      ['types at a human pace', { elapsed_ms: '8000' }],
      [
        'has autofill fill the hidden field',
        { subject: 'Jane', elapsed_ms: '8000' }
      ],
      ['has no JavaScript, or calls the API directly', {}],
      [
        'shares a few links',
        {
          message: 'See https://a.example, https://b.example and www.c.example'
        }
      ]
    ])('delivers when a person %s', async (_, fields) => {
      const fetchMock = deliverable();

      const response = await submit(fields);

      expect(response.status).toBe(200);
      expect(fetchMock).toHaveBeenCalledOnce();
      const [, init] = fetchMock.mock.calls[0];
      expect(init.body).toContain('Test Person');
    });

    it('asks for fewer links with a structured 400 and sends nothing', async () => {
      const fetchMock = deliverable();
      const links = Array.from(
        { length: 4 },
        (_, i) => `https://site${i}.example`
      ).join(' ');

      const response = await submit({ elapsed_ms: '8000', message: links });

      expect(response.status).toBe(400);
      const body = await response.json();
      expect(body.error.code).toBe('too_many_links');
      expect(body.error.hint).toBeTruthy();
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });

  it('returns structured JSON 405 with Allow header for other methods', async () => {
    const response = await ALL({
      request: new Request('http://localhost/api/contact', { method: 'GET' })
    } as ApiContext);

    expect(response.status).toBe(405);
    expect(response.headers.get('Allow')).toBe('POST');
    const body = await response.json();
    expect(body.error.code).toBe('method_not_allowed');
  });
});
