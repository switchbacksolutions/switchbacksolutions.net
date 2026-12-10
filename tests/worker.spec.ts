import { test, expect } from '@playwright/test';
import worker from '../worker.js';

const URL_ = 'https://www.switchbacksolutions.net/contact';

function makeEnv(sendImpl?: (msg: any) => Promise<any>) {
  const sent: any[] = [];
  return {
    sent,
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
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(body).toString(),
  });

test.describe('contact worker', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'node-only test');

  test('emails a valid submission with reply-to set', async () => {
    const env = makeEnv();
    const res = await worker.fetch(post({ name: 'Jane\r\nBcc: x', email: 'jane@example.com', message: 'Hi', 'bot-field': '' }), env);
    expect(res.status).toBe(200);
    expect(env.sent).toHaveLength(1);
    expect(env.sent[0].to).toBe('hello@switchbacksolutions.net');
    expect(env.sent[0].replyTo).toEqual({ email: 'jane@example.com', name: 'Jane Bcc: x' });
    expect(env.sent[0].subject).not.toMatch(/[\r\n]/);
    expect(env.sent[0].text).toBe('Name: Jane Bcc: x\nEmail: jane@example.com\n\nHi');
  });

  test('drops honeypot submissions silently', async () => {
    const env = makeEnv();
    const res = await worker.fetch(post({ name: 'Bot', email: 'b@example.com', message: 'spam', 'bot-field': 'x' }), env);
    expect(res.status).toBe(200);
    expect(env.sent).toHaveLength(0);
  });

  test('rejects invalid fields', async () => {
    const env = makeEnv();
    const res = await worker.fetch(post({ name: 'Jane', email: 'nope', message: 'Hi' }), env);
    expect(res.status).toBe(400);
    expect(env.sent).toHaveLength(0);
  });

  test('accepts an empty optional track without changing the message', async () => {
    const env = makeEnv();
    const res = await worker.fetch(post({ name: 'Jane', email: 'jane@example.com', message: 'Hi', track: '' }), env);
    expect(res.status).toBe(200);
    expect(env.sent[0].text).toBe('Name: Jane\nEmail: jane@example.com\n\nHi');
  });

  test('rejects unlisted and injected track values without sending', async () => {
    for (const track of ['unknown', 'trail\r\nBcc: other@example.com', 'public-spaces' + 'x'.repeat(200)]) {
      const env = makeEnv();
      const res = await worker.fetch(post({ name: 'Jane', email: 'jane@example.com', message: 'Hi', track }), env);
      expect(res.status).toBe(400);
      expect(env.sent).toHaveLength(0);
    }
  });

  test('keeps the honeypot check before track validation', async () => {
    const env = makeEnv();
    const res = await worker.fetch(post({ name: 'Bot', email: 'bot@example.com', message: 'Hi', track: 'unknown', 'bot-field': 'spam' }), env);
    expect(res.status).toBe(200);
    expect(env.sent).toHaveLength(0);
  });

  test('returns 502 when sending fails', async () => {
    const env = makeEnv(async () => { throw Object.assign(new Error('boom'), { code: 'E_DELIVERY_FAILED' }); });
    const res = await worker.fetch(post({ name: 'Jane', email: 'jane@example.com', message: 'Hi' }), env);
    expect(res.status).toBe(502);
  });

  test('serves assets for GET /contact', async () => {
    const env = makeEnv();
    const res = await worker.fetch(new Request(URL_), env);
    expect(await res.text()).toBe('asset');
  });
});
