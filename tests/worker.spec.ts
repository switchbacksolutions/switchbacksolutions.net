import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import worker from '../worker.js';
import { passed, restoreFetch, stubSiteverify } from './turnstile';

const URL_ = 'https://www.switchbacksolutions.net/contact';
const SUBMISSION_ID = '3f0c8a52-6f4e-4b7a-9d55-0c7a4f1f2b11';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

function makeEnv(sendImpl?: (msg: any) => Promise<any>, recordImpl?: (lead: any) => Promise<any>) {
  const sent: any[] = [];
  const leads: any[] = [];
  return {
    sent,
    leads,
    TURNSTILE_SECRET_KEY: 'test-secret',
    CRM: {
      recordLead: async (lead: any) => {
        leads.push(lead);
        return recordImpl ? recordImpl(lead) : { ok: true, value: {} };
      },
    },
    ASSETS: { fetch: async () => new Response('asset') },
    EMAIL: {
      send: async (msg: any) => {
        sent.push(msg);
        return sendImpl ? sendImpl(msg) : { messageId: 'id' };
      },
    },
  };
}

const post = (body: Record<string, string>) =>
  new Request(URL_, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'CF-Connecting-IP': '203.0.113.7' },
    body: new URLSearchParams({ 'cf-turnstile-response': 'token', ...body }).toString(),
  });

const jane = { name: 'Jane', email: 'jane@example.com', message: 'Hi' };

async function submit(env: any, body: Record<string, string> = jane) {
  const pending: Promise<unknown>[] = [];
  const response = await worker.fetch(post(body), env, { waitUntil: (promise: Promise<unknown>) => { pending.push(promise); } });
  return { response, pending, settled: () => Promise.all(pending) };
}

function captureLogs() {
  const lines: string[] = [];
  const original = { error: console.error, warn: console.warn, log: console.log };
  const capture = (...args: unknown[]) => { lines.push(args.map(String).join(' ')); };
  Object.assign(console, { error: capture, warn: capture, log: capture });
  return { lines, restore: () => Object.assign(console, original) };
}

test.describe('contact worker', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'node-only test');

  let checks: RequestInit[];
  let logs: ReturnType<typeof captureLogs>;
  test.beforeEach(() => {
    checks = stubSiteverify();
    logs = captureLogs();
  });
  test.afterEach(() => {
    logs.restore();
    restoreFetch();
  });

  test('emails a valid submission with reply-to set', async () => {
    const env = makeEnv();
    const res = (await submit(env, { name: 'Jane\r\nBcc: x', email: 'jane@example.com', message: 'Hi', 'bot-field': '' })).response;
    expect(res.status).toBe(200);
    expect(env.sent).toHaveLength(1);
    expect(env.sent[0].to).toBe('hello@switchbacksolutions.net');
    expect(env.sent[0].replyTo).toEqual({ email: 'jane@example.com', name: 'Jane Bcc: x' });
    expect(env.sent[0].subject).not.toMatch(/[\r\n]/);
    expect(env.sent[0].text).toBe('Name: Jane Bcc: x\nEmail: jane@example.com\n\nHi');
  });

  test('drops honeypot submissions silently', async () => {
    const env = makeEnv();
    const res = (await submit(env, { name: 'Bot', email: 'b@example.com', message: 'spam', 'bot-field': 'x' })).response;
    expect(res.status).toBe(200);
    expect(env.sent).toHaveLength(0);
  });

  test('rejects invalid fields', async () => {
    const env = makeEnv();
    const res = (await submit(env, { name: 'Jane', email: 'nope', message: 'Hi' })).response;
    expect(res.status).toBe(400);
    expect(env.sent).toHaveLength(0);
  });

  test('accepts an empty optional track without changing the message', async () => {
    const env = makeEnv();
    const res = (await submit(env, { name: 'Jane', email: 'jane@example.com', message: 'Hi', track: '' })).response;
    expect(res.status).toBe(200);
    expect(env.sent[0].text).toBe('Name: Jane\nEmail: jane@example.com\n\nHi');
  });

  test('rejects unlisted and injected track values without sending', async () => {
    for (const track of ['unknown', 'trail\r\nBcc: other@example.com', 'public-spaces' + 'x'.repeat(200)]) {
      const env = makeEnv();
      const res = (await submit(env, { name: 'Jane', email: 'jane@example.com', message: 'Hi', track })).response;
      expect(res.status).toBe(400);
      expect(env.sent).toHaveLength(0);
    }
  });

  test('keeps the honeypot check before track validation', async () => {
    const env = makeEnv();
    const res = (await submit(env, { name: 'Bot', email: 'bot@example.com', message: 'Hi', track: 'unknown', 'bot-field': 'spam' })).response;
    expect(res.status).toBe(200);
    expect(env.sent).toHaveLength(0);
  });

  test('returns 502 when sending fails', async () => {
    const env = makeEnv(async () => { throw Object.assign(new Error('boom'), { code: 'E_DELIVERY_FAILED' }); });
    const res = (await submit(env, { name: 'Jane', email: 'jane@example.com', message: 'Hi' })).response;
    expect(res.status).toBe(502);
  });

  test('serves assets for GET /contact', async () => {
    const env = makeEnv();
    const res = await worker.fetch(new Request(URL_), env);
    expect(await res.text()).toBe('asset');
  });

  test('binds the CRM lead entrypoint', () => {
    const config = JSON.parse(readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8'));
    expect(config.services).toEqual([{ binding: 'CRM', service: 'switchback-crm', entrypoint: 'WebsiteLeads' }]);
  });

  test('records exactly the contract fields for a TrakCount submission', async () => {
    const env = makeEnv();
    const before = Date.now();
    const { response, settled } = await submit(env, {
      name: 'Jane\tDoe', email: 'jane@example.com', message: 'Hi\nthere\u0007', track: 'trail', about: 'trakcount',
      entryPage: '/trail-counter', submissionId: SUBMISSION_ID,
    });
    await settled();
    expect(response.status).toBe(200);
    expect(env.leads).toEqual([{
      contractVersion: 1,
      submissionId: SUBMISSION_ID,
      submittedAt: expect.stringMatching(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/),
      intent: 'trakcount',
      entryPage: '/trail-counter',
      name: 'Jane Doe',
      email: 'jane@example.com',
      message: 'TrakCount site: Trail organization\nHi\nthere',
    }]);
    expect(Date.parse(env.leads[0].submittedAt)).toBeGreaterThanOrEqual(before);
  });

  test('derives the intent from track or about and ignores unknown about values', async () => {
    for (const [fields, intent, message] of [
      [{}, 'other', 'Hi'],
      [{ about: 'trakcount' }, 'trakcount', 'Hi'],
      [{ about: 'something-else' }, 'other', 'Hi'],
      [{ track: 'public-spaces' }, 'trakcount', 'TrakCount site: Public space\nHi'],
      [{ track: 'trail', about: 'something-else' }, 'trakcount', 'TrakCount site: Trail organization\nHi'],
    ] as const) {
      const env = makeEnv();
      const { response, settled } = await submit(env, { ...jane, ...fields });
      await settled();
      expect(response.status).toBe(200);
      expect(env.leads[0]).toMatchObject({ intent, message });
    }
  });

  test('keeps the CRM message within 10,000 characters with the track line first', async () => {
    const env = makeEnv();
    await (await submit(env, { ...jane, message: 'x'.repeat(10000), track: 'trail' })).settled();
    expect(env.leads[0].message).toHaveLength(10000);
    expect(env.leads[0].message).toMatch(/^TrakCount site: Trail organization\nx/);
    expect(env.sent[0].text).toContain('x'.repeat(10000));
  });

  test('records only a path as the entry page', async () => {
    for (const [entryPage, expected] of [
      ['/trails?email=a@example.com', '/trails'],
      ['/trails#top', '/trails'],
      ['https://example.com/x', '/contact'],
      ['', '/contact'],
      ['/a\r\nb', '/contact'],
      ['/' + 'a'.repeat(200), '/contact'],
    ]) {
      const env = makeEnv();
      await (await submit(env, { ...jane, entryPage })).settled();
      expect(env.leads[0].entryPage).toBe(expected);
    }
  });

  test('replaces a missing or invalid submission id', async () => {
    for (const submissionId of ['', 'nope', SUBMISSION_ID + 'x']) {
      const env = makeEnv();
      await (await submit(env, { ...jane, submissionId })).settled();
      expect(env.leads[0].submissionId).toMatch(UUID);
      expect(env.leads[0].submissionId).not.toBe(SUBMISSION_ID);
    }
  });

  test('verifies the token with the secret, visitor address, and a 5-second limit', async () => {
    const realTimeout = AbortSignal.timeout;
    const limits: number[] = [];
    AbortSignal.timeout = (ms) => { limits.push(ms); return realTimeout.call(AbortSignal, ms); };
    try {
      await submit(makeEnv());
    } finally {
      AbortSignal.timeout = realTimeout;
    }
    expect(checks).toHaveLength(1);
    expect(checks[0].method).toBe('POST');
    expect(Object.fromEntries(checks[0].body as URLSearchParams)).toEqual({ secret: 'test-secret', response: 'token', remoteip: '203.0.113.7' });
    expect(checks[0].signal).toBeInstanceOf(AbortSignal);
    expect(limits).toEqual([5000]);
  });

  test('sends nothing without a token', async () => {
    const env = makeEnv();
    const { response, pending } = await submit(env, { ...jane, 'cf-turnstile-response': '' });
    expect(response.status).toBe(403);
    expect(checks).toHaveLength(0);
    expect(env.sent).toHaveLength(0);
    expect(pending).toHaveLength(0);
    expect(env.leads).toHaveLength(0);
  });

  for (const [name, status, result] of [
    ['a failed token', 200, { success: false, 'error-codes': ['invalid-input-response'] }],
    ['a wrong hostname', 200, { ...passed, hostname: 'example.com' }],
    ['a missing hostname', 200, { success: true }],
    ['a rejected verification request', 400, { success: false, 'error-codes': ['bad-request'] }],
  ] as const) {
    test(`sends nothing for ${name}`, async () => {
      stubSiteverify(() => Response.json(result, { status }));
      const env = makeEnv();
      const { response, pending } = await submit(env);
      expect(response.status).toBe(403);
      expect(env.sent).toHaveLength(0);
      expect(pending).toHaveLength(0);
      expect(env.leads).toHaveLength(0);
    });
  }

  for (const [name, respond] of [
    ['cannot be reached', () => { throw new TypeError('network'); }],
    ['times out', () => { throw new DOMException('timed out', 'TimeoutError'); }],
    ['returns a server error', () => Response.json({ success: false }, { status: 503 })],
    ['returns no JSON', () => new Response('<html>')],
    ['reports an internal error', () => Response.json({ success: false, 'error-codes': ['internal-error'] })],
  ] as const) {
    test(`still emails but records no lead when the Turnstile check ${name}`, async () => {
      stubSiteverify(respond);
      const env = makeEnv();
      const { response, pending } = await submit(env);
      expect(response.status).toBe(200);
      expect(env.sent).toHaveLength(1);
      expect(pending).toHaveLength(0);
      expect(env.leads).toHaveLength(0);
      expect(logs.lines).toEqual(['turnstile unavailable']);
    });
  }

  const misconfigured: [string, string | undefined, number][] = [
    ['is absent', undefined, 0],
    ['is refused as missing', 'missing-input-secret', 1],
    ['is refused as invalid', 'invalid-input-secret', 1],
  ];
  for (const [name, code, expectedChecks] of misconfigured) {
    for (const emailWorks of [true, false]) {
      test(`does not turn visitors away when the Turnstile secret ${name} and the email ${emailWorks ? 'works' : 'fails'}`, async () => {
        const calls = stubSiteverify(() => Response.json({ success: false, 'error-codes': [code] }, { status: 400 }));
        const env: any = makeEnv(async () => { if (!emailWorks) throw Object.assign(new Error('x'), { code: 'E_X' }); });
        if (!code) delete env.TURNSTILE_SECRET_KEY;
        const { response, pending } = await submit(env);
        expect(response.status).toBe(emailWorks ? 200 : 502);
        expect(calls).toHaveLength(expectedChecks);
        expect(env.sent).toHaveLength(1);
        expect(pending).toHaveLength(0);
        expect(env.leads).toHaveLength(0);
        expect(logs.lines).toEqual(['turnstile misconfigured', ...(emailWorks ? [] : ['contact send failed E_X'])]);
      });
    }
  }

  test('declares the required secret and keeps logs without request details', () => {
    const config = JSON.parse(readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8'));
    expect(config.secrets).toEqual({ required: ['TURNSTILE_SECRET_KEY'] });
    expect(config.observability).toEqual({ enabled: true, logs: { enabled: true, invocation_logs: false } });
  });

  test('verifies, then emails, then records, without waiting for the CRM', async () => {
    const order: string[] = [];
    stubSiteverify(() => { order.push('verify'); return Response.json(passed); });
    const env = makeEnv(async () => { order.push('email'); }, () => { order.push('record'); return new Promise(() => {}); });
    const { response, pending } = await submit(env);
    expect(response.status).toBe(200);
    expect(order).toEqual(['verify', 'email', 'record']);
    expect(pending).toHaveLength(1);
  });

  const visitor = { name: 'Private Name', email: 'private@example.com', message: 'private message' };
  for (const [name, recordImpl, code] of [
    ['throws', async (lead: any) => { throw new Error(`bad lead ${lead.name} ${lead.email} ${lead.message}`); }, 'exception'],
    ['returns ok: false', async (lead: any) => ({ ok: false, error: { code: 'invalid', message: `bad ${lead.name} ${lead.email} ${lead.message}` } }), 'invalid'],
  ] as const) {
    test(`succeeds and logs only the code when the CRM ${name}`, async () => {
      const env = makeEnv(undefined, recordImpl);
      const { response, settled } = await submit(env, visitor);
      await settled();
      expect(response.status).toBe(200);
      expect(env.sent).toHaveLength(1);
      expect(logs.lines).toEqual([`lead record failed ${code}`]);
    });
  }

  test('succeeds without a CRM binding', async () => {
    const env: any = makeEnv();
    delete env.CRM;
    const { response, settled } = await submit(env);
    await settled();
    expect(response.status).toBe(200);
    expect(env.sent).toHaveLength(1);
    expect(logs.lines).toEqual(['lead record failed exception']);
  });

  test('still records the lead when the email fails, and logs no visitor details', async () => {
    const env = makeEnv(async (msg) => { throw Object.assign(new Error(`cannot send ${msg.text}`), { code: 'E_DELIVERY_FAILED' }); });
    const { response, settled } = await submit(env, { ...visitor, submissionId: SUBMISSION_ID });
    await settled();
    expect(response.status).toBe(502);
    expect(env.leads).toHaveLength(1);
    expect(env.leads[0].submissionId).toBe(SUBMISSION_ID);
    expect(logs.lines).toEqual(['contact send failed E_DELIVERY_FAILED']);
  });
});
