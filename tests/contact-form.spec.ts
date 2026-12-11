import { test, expect } from '@playwright/test';
import worker from '../worker.js';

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
        });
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
