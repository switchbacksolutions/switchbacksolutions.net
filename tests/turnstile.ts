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

export const stubWidget = (page: Page, mode: 'ready' | 'pending' | 'error' | 'unsupported' | 'render throws' | 'reset throws' = 'ready') =>
  page.route('https://challenges.cloudflare.com/**', (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `{
        const mode = '${mode}';
        let input, onToken, count = 1;
        window.turnstileResets = 0;
        window.issueToken = () => { input.value = 'token-' + count; onToken?.(input.value); };
        window.turnstile = {
          render(container, options) {
            if (mode === 'render throws') throw new Error('render');
            input = document.createElement('input');
            input.type = 'hidden';
            input.name = 'cf-turnstile-response';
            if (mode === 'ready' || mode === 'reset throws') input.value = 'token-1';
            onToken = options.callback;
            container.dataset.sitekey = options.sitekey;
            container.append(input);
            if (mode === 'error') options['error-callback']();
            if (mode === 'unsupported') options['unsupported-callback']?.();
            return 'widget';
          },
          reset() {
            window.turnstileResets++;
            if (mode === 'reset throws') throw new Error('reset');
            input.value = 'token-' + ++count;
          },
          remove() {},
        };
      }`,
    }));
