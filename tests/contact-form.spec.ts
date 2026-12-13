import { test, expect, type Page } from '@playwright/test';
import worker from '../worker.js';
import { restoreFetch, stubSiteverify, stubWidget } from './turnstile';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

async function fillForm(page: Page) {
  await page.getByLabel('Name').fill('Jane Doe');
  await page.getByLabel('Email').fill('jane@example.com');
  await page.getByLabel('Message').fill('We want to count trail use.');
}

async function capturePosts(page: Page, respond: (attempt: number) => number | 'network error' = () => 200) {
  const posts: Record<string, string>[] = [];
  await page.route('/contact', async (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    posts.push(Object.fromEntries(new URLSearchParams(route.request().postData() ?? '')));
    const result = respond(posts.length);
    if (result === 'network error') return route.abort();
    await route.fulfill({ status: result, body: '' });
  });
  return posts;
}

const send = (page: Page) => page.getByRole('button', { name: 'Send Message' }).click();

test.beforeEach(({ page }) => stubWidget(page));

test.afterEach(restoreFetch);

test.describe('Contact form', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/contact');
  });

  test('renders all form fields', async ({ page }) => {
    const form = page.locator('#contact-form');
    await expect(form).toBeVisible();
    await expect(form.locator('input[name="name"]')).toBeVisible();
    await expect(form.locator('input[name="email"]')).toBeVisible();
    await expect(form.locator('textarea[name="message"]')).toBeVisible();
    await expect(form.locator('button[type="submit"]')).toBeVisible();
  });

  test('has accessible labels for all fields', async ({ page }) => {
    await expect(page.getByLabel('Name')).toBeVisible();
    await expect(page.getByLabel('Email')).toBeVisible();
    await expect(page.getByLabel('Message')).toBeVisible();
    await expect(page.getByLabel('TrakCount site (optional)')).toBeVisible();
    await expect(page.getByLabel('TrakCount site (optional)')).not.toHaveAttribute('required');
  });

  test('honeypot bot-field is hidden', async ({ page }) => {
    const botField = page.locator('input[name="bot-field"]');
    await expect(botField).toBeHidden();
  });

  test('form posts to the contact endpoint', async ({ page }) => {
    const form = page.locator('#contact-form');
    await expect(form).toHaveAttribute('method', 'POST');
    await expect(form.locator('input[name="bot-field"]')).toHaveCount(1);
  });

  test('required fields block submission when empty', async ({ page }) => {
    await page.locator('button[type="submit"]').click();
    // Browser native validation prevents submission; form should still be visible
    await expect(page.locator('#contact-form')).toBeVisible();
    await expect(page.locator('#form-success')).toBeHidden();
  });

  test('shows success state after valid submission', async ({ page }) => {
    await page.route('/contact', async (route) => {
      if (route.request().method() === 'POST') {
        await route.fulfill({ status: 200, body: 'OK' });
      } else {
        await route.continue();
      }
    });

    await page.getByLabel('Name').fill('Jane Doe');
    await page.getByLabel('Email').fill('jane@example.com');
    await page.getByLabel('Message').fill('I would love to work together on my project.');

    await page.locator('button[type="submit"]').click();

    await expect(page.locator('#form-success')).toBeVisible();
    await expect(page.locator('#contact-form')).toBeHidden();
  });


  for (const [value, label] of [['trail', 'Trail organization'], ['public-spaces', 'Public space']]) {
    test(`delivers the optional ${label} choice to the contact handler`, async ({ page }) => {
      stubSiteverify();
      const sent: { text: string; subject: string }[] = [];
      await page.route('/contact', async (route) => {
        if (route.request().method() !== 'POST') return route.continue();
        const request = new Request('https://www.switchbacksolutions.net/contact', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: route.request().postData(),
        });
        const response = await worker.fetch(request, {
          EMAIL: { send: async (message: { text: string; subject: string }) => { sent.push(message); } },
          CRM: { recordLead: async () => ({ ok: true }) },
        }, { waitUntil: () => {} });
        await route.fulfill({ status: response.status, body: await response.text() });
      });
      await page.getByLabel('Name', { exact: true }).fill('Site coordinator');
      await page.getByLabel('Email', { exact: true }).fill('coordinator@example.com');
      await page.getByLabel('TrakCount site (optional)').selectOption(value);
      await page.getByLabel('Message', { exact: true }).fill('We need counts for our grant report.');
      await page.getByRole('button', { name: 'Send Message' }).click();
      await expect(page.locator('#form-success')).toBeVisible();
      expect(sent).toHaveLength(1);
      expect(sent[0].text).toContain(`TrakCount site: ${label}\n`);
      expect(sent[0].text).toContain('We need counts for our grant report.');
      expect(sent[0].subject).toBe('Contact form: Site coordinator');
    });
  }

  test('shows error message when submission fails', async ({ page }) => {
    await page.route('/contact', async (route) => {
      if (route.request().method() === 'POST') {
        await route.fulfill({ status: 500, body: 'Error' });
      } else {
        await route.continue();
      }
    });

    await page.getByLabel('Name').fill('Jane Doe');
    await page.getByLabel('Email').fill('jane@example.com');
    await page.getByLabel('Message').fill('Testing error path.');

    await page.locator('button[type="submit"]').click();

    const errorEl = page.locator('#form-error');
    await expect(errorEl).toBeVisible();
    await expect(errorEl).toContainText(/something went wrong/i);
    // Submit button re-enabled
    await expect(page.locator('button[type="submit"]')).not.toBeDisabled();
  });
});

test.describe('Contact form lead details', () => {
  test('sends the about value, a submission id, and the Turnstile token', async ({ page }) => {
    const posts = await capturePosts(page);
    await page.goto('/contact?about=trakcount');
    await expect(page.locator('.turnstile')).toHaveAttribute('data-sitekey', /^0x[\w-]+$/);
    await fillForm(page);
    await send(page);
    await expect(page.locator('#form-success')).toBeVisible();
    expect(posts).toEqual([{
      'bot-field': '', name: 'Jane Doe', email: 'jane@example.com', message: 'We want to count trail use.', track: '',
      about: 'trakcount', entryPage: '/contact', submissionId: expect.stringMatching(UUID), 'cf-turnstile-response': 'token-1',
    }]);
  });

  test('sends the path of the linking page after in-site navigation', async ({ page }) => {
    const posts = await capturePosts(page);
    await page.goto('/trail-counter?utm_source=test');
    await page.locator('main').getByRole('link', { name: /Become a Community Partner/ }).click();
    await expect(page).toHaveURL(/\/contact\?about=trakcount$/);
    await fillForm(page);
    await send(page);
    await expect(page.locator('#form-success')).toBeVisible();
    expect(posts[0]).toMatchObject({ about: 'trakcount', entryPage: '/trail-counter' });
  });

  for (const [name, referer, expected] of [
    ['a same-site', 'http://localhost:PORT/trails?x=1', '/trails'],
    ['an external', 'https://example.com/private?x=1', '/contact'],
  ]) {
    test(`uses only the path of ${name} referrer`, async ({ page, baseURL }) => {
      await page.goto('/contact', { referer: referer.replace('http://localhost:PORT', baseURL!) });
      await expect(page.locator('input[name="entryPage"]')).toHaveValue(expected);
    });
  }

  test('works again after leaving the page and returning', async ({ page }) => {
    const posts = await capturePosts(page);
    await page.goto('/contact');
    const id = page.locator('input[name="submissionId"]');
    await expect(id).toHaveValue(UUID);
    const first = await id.inputValue();
    await page.locator('footer').getByRole('link', { name: 'About' }).click();
    await expect(page).toHaveURL(/\/about$/);
    await page.locator('footer').getByRole('link', { name: 'Contact' }).click();
    await expect(page).toHaveURL(/\/contact$/);
    await fillForm(page);
    await expect(page.locator('input[name="cf-turnstile-response"]')).toHaveCount(1);
    await send(page);
    await expect(page.locator('#form-success')).toBeVisible();
    expect(posts).toHaveLength(1);
    expect(posts[0]).toMatchObject({ entryPage: '/about', submissionId: expect.stringMatching(UUID) });
    expect(posts[0].submissionId).not.toBe(first);
  });

  test('keeps the text and resets the widget after a failed verification', async ({ page }) => {
    const posts = await capturePosts(page, (attempt) => (attempt === 1 ? 403 : 200));
    await page.goto('/contact');
    await fillForm(page);
    await send(page);
    await expect(page.locator('#form-error')).toContainText(/could not confirm.*try again/i);
    await expect(page.getByLabel('Name')).toHaveValue('Jane Doe');
    await expect(page.getByLabel('Email')).toHaveValue('jane@example.com');
    await expect(page.getByLabel('Message')).toHaveValue('We want to count trail use.');
    await send(page);
    await expect(page.locator('#form-success')).toBeVisible();
    expect(posts.map((post) => post['cf-turnstile-response'])).toEqual(['token-1', 'token-2']);
  });

  test('resubmits with the same id and a fresh token after a network error, then makes a new id', async ({ page }) => {
    const posts = await capturePosts(page, (attempt) => (attempt === 1 ? 'network error' : 200));
    await page.goto('/contact');
    await fillForm(page);
    await send(page);
    await expect(page.locator('#form-error')).toContainText(/something went wrong/i);
    await send(page);
    await expect(page.locator('#form-success')).toBeVisible();
    expect(posts).toHaveLength(2);
    expect(posts[1].submissionId).toBe(posts[0].submissionId);
    expect(posts[1]['cf-turnstile-response']).not.toBe(posts[0]['cf-turnstile-response']);
    const next = await page.locator('input[name="submissionId"]').inputValue();
    expect(next).toMatch(UUID);
    expect(next).not.toBe(posts[0].submissionId);
  });

  test('still submits when the Turnstile script is blocked', async ({ page }) => {
    await page.route('https://challenges.cloudflare.com/**', (route) => route.abort());
    const posts = await capturePosts(page, () => 403);
    await page.goto('/contact');
    await fillForm(page);
    await send(page);
    await expect(page.locator('#form-error')).toContainText('hello@switchbacksolutions.net');
    expect(posts).toHaveLength(1);
  });
});

test.describe('Contact form with a troubled widget', () => {
  test('asks the visitor to wait while the check is running, then sends', async ({ page }) => {
    await stubWidget(page, 'pending');
    const posts = await capturePosts(page);
    await page.goto('/contact');
    await expect(page.locator('.turnstile')).toHaveAttribute('data-sitekey', /./);
    await fillForm(page);
    await send(page);
    await expect(page.locator('#form-error')).toHaveText('Still checking, please wait a moment.');
    await expect(page.getByRole('button', { name: 'Send Message' })).toBeEnabled();
    await expect(page.getByLabel('Message')).toHaveValue('We want to count trail use.');
    expect(posts).toHaveLength(0);
    expect(await page.evaluate(() => (window as any).turnstileResets)).toBe(0);
    await page.evaluate(() => (window as any).issueToken());
    await expect(page.getByRole('alert')).toHaveText('Ready. Press Send Message again.');
    await send(page);
    await expect(page.locator('#form-success')).toBeVisible();
    expect(posts).toHaveLength(1);
  });

  test('shows nothing new when the token arrives without a waiting message', async ({ page }) => {
    await stubWidget(page, 'pending');
    await capturePosts(page, () => 403);
    await page.goto('/contact');
    await expect(page.locator('.turnstile')).toHaveAttribute('data-sitekey', /./);
    await page.evaluate(() => (window as any).issueToken());
    await expect(page.locator('#form-error')).toBeHidden();
    await fillForm(page);
    await send(page);
    await expect(page.locator('#form-error')).toContainText(/could not confirm/i);
    await page.evaluate(() => (window as any).issueToken());
    await expect(page.locator('#form-error')).toContainText(/could not confirm/i);
  });

  for (const mode of ['error', 'unsupported', 'render throws', 'reset throws'] as const) {
    test(`never strands the visitor when the widget mode is: ${mode}`, async ({ page }) => {
      await stubWidget(page, mode);
      const posts = await capturePosts(page, () => 403);
      await page.goto('/contact');
      await page.waitForFunction(() => (window as any).turnstile);
      await fillForm(page);
      await send(page);
      await expect(page.locator('#form-error')).toContainText('hello@switchbacksolutions.net');
      await expect(page.getByRole('button', { name: 'Send Message' })).toBeEnabled();
      expect(posts).toHaveLength(1);
    });
  }

  test('keeps the form working when the widget throws on a return visit', async ({ page }) => {
    await stubWidget(page, 'render throws');
    const posts = await capturePosts(page);
    await page.goto('/contact');
    await page.waitForFunction(() => (window as any).turnstile);
    await page.locator('footer').getByRole('link', { name: 'About' }).click();
    await expect(page).toHaveURL(/\/about$/);
    await page.locator('footer').getByRole('link', { name: 'Contact' }).click();
    await expect(page).toHaveURL(/\/contact$/);
    await fillForm(page);
    await send(page);
    await expect(page.locator('#form-success')).toBeVisible();
    expect(posts[0].submissionId).toMatch(UUID);
  });
});

test.describe('Contact form without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('gives the email address', async ({ page }) => {
    await page.goto('/contact');
    await expect(page.getByText(/needs JavaScript/)).toBeVisible();
    await expect(page.locator('main').getByRole('link', { name: 'hello@switchbacksolutions.net' })).toHaveAttribute('href', 'mailto:hello@switchbacksolutions.net');
  });
});
