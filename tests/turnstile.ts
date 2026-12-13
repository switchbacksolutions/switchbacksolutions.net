import type { Page } from '@playwright/test';

export const SITEVERIFY = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
export const passed = { success: true, hostname: 'www.switchbacksolutions.net', 'error-codes': [] };

const realFetch = globalThis.fetch;

export function stubSiteverify(respond: (init: RequestInit) => Response | Promise<Response> = () => Response.json(passed)) {
  const calls: RequestInit[] = [];
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    if (String(url) !== SITEVERIFY) throw new Error(`Unexpected request to ${url}`);
    calls.push(init);
    return respond(init);
  }) as typeof fetch;
  return calls;
}

export const restoreFetch = () => { globalThis.fetch = realFetch; };

export const stubWidget = (page: Page) =>
  page.route('https://challenges.cloudflare.com/**', (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `{
        let input, count = 1;
        window.turnstile = {
          render(container, options) {
            input = document.createElement('input');
            input.type = 'hidden';
            input.name = 'cf-turnstile-response';
            input.value = 'token-1';
            container.dataset.sitekey = options.sitekey;
            container.append(input);
            return 'widget';
          },
          reset() { input.value = 'token-' + ++count; },
          remove() {},
        };
      }`,
    }));
