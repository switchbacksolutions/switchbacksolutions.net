import { test, expect } from '@playwright/test';

const normalize = (text: string) => text.replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();
const retiredClaims = /Trak Count|battery[ -]powered|IP67|waterproof|submersi(?:on|ble)|open hardware|\$\d|fraction of (?:the |what)|grant-ready reports|export (?:usage|data|reports)|\bCSV\b|\d+%|no photos|no tracking|no personally identifiable|facial recognition|GDPR|seeking pilot|become a pilot|2[–-]3 organizations|early access pricing/i;

function markdownSection(markdown: string, id: string) {
  const marker = `<a id="${id}"></a>`;
  expect(markdown).toContain(marker);
  return normalize(markdown.split(marker)[1].split('<a id=')[0]);
}

test.describe('TrakCount', () => {
  test('keeps HTML, markdown, and metadata synchronized', async ({ page, request }) => {
    await page.goto('/trail-counter');
    const response = await request.get('/trail-counter.md');
    expect(response.ok()).toBeTruthy();
    const markdown = await response.text();
    const title = await page.title();
    expect(title).toContain('TrakCount');
    expect(title).toContain('by Switchback Solutions');
    expect(markdown).toContain(`title: "${title}"`);
    const description = await page.locator('meta[name="description"]').getAttribute('content');
    expect(markdown).toContain(`description: "${description}"`);
    await expect(page.locator('link[rel="alternate"][href="/trail-counter.md"]')).toHaveAttribute('type', 'text/markdown');

    const blocks = await page.locator('main p, main h1, main h2, main h3, .spotlight-feature, .step-text').allInnerTexts();
    for (const block of blocks) {
      expect(normalize(markdown).toLowerCase()).toContain(normalize(block).toLowerCase());
    }
    expect(await page.locator('main').innerText()).not.toMatch(retiredClaims);
    expect(markdown).not.toMatch(retiredClaims);
    await expect(page.locator('main a[href="/contact"]')).toHaveCount(3);
    expect(markdown).toContain('[Discuss Your Site](https://www.switchbacksolutions.net/contact)');
  });

  test('puts both working audience paths immediately after the shared hero', async ({ page, request }) => {
    await page.goto('/trail-counter');
    const paths = page.locator('.hero-section + section').getByRole('navigation', { name: 'TrakCount audiences' });
    await expect(paths).toBeVisible();
    await expect(paths.getByRole('link')).toHaveCount(2);
    const markdown = await (await request.get('/trail-counter.md')).text();
    for (const [name, id] of [['Trail Organizations', 'trail-organizations'], ['Public Spaces', 'public-spaces']]) {
      const link = paths.getByRole('link', { name });
      await expect(link).toHaveAttribute('href', `#${id}`);
      expect(markdown).toContain(`[${name}](#${id})`);
      expect(markdownSection(markdown, id)).toContain('grant applications');
      await link.click();
      await expect(page).toHaveURL(new RegExp(`#${id}$`));
      await expect(page.locator(`#${id} h2`)).toBeInViewport();
      const section = await page.locator(`#${id}`).boundingBox();
      const header = await page.locator('header').boundingBox();
      expect(section!.y).toBeGreaterThanOrEqual(header!.y + header!.height);
    }
    const width = await page.evaluate(() => ({ document: document.documentElement.scrollWidth, viewport: window.innerWidth }));
    expect(width.document).toBeLessThanOrEqual(width.viewport);
    for (const image of await page.locator('main img').all()) {
      expect(await image.evaluate((element: HTMLImageElement) => element.complete && element.naturalWidth > 0)).toBeTruthy();
    }
  });

  test('fits the header and product page across responsive widths', async ({ page }) => {
    await page.goto('/trail-counter');
    for (const width of [390, 769, 900, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const bounds = await page.evaluate(() => {
        const header = document.querySelector('header')!;
        return {
          document: document.documentElement.scrollWidth,
          viewport: window.innerWidth,
          header: header.scrollWidth,
          links: [...header.querySelectorAll('a')].map(link => link.getBoundingClientRect().right),
        };
      });
      expect(bounds.document, `page at ${width}px`).toBeLessThanOrEqual(bounds.viewport);
      expect(bounds.header, `header at ${width}px`).toBeLessThanOrEqual(bounds.viewport);
      for (const right of bounds.links) expect(right).toBeLessThanOrEqual(bounds.viewport);
    }
  });

  test('distinguishes current counting, pilot classification, and planned features', async ({ page, request }) => {
    await page.goto('/trail-counter');
    const markdown = await (await request.get('/trail-counter.md')).text();
    for (const format of ['html', 'markdown']) {
      const section = async (id: string) => format === 'html'
        ? normalize(await page.locator(`#${id}`).innerText())
        : markdownSection(markdown, id);
      const current = await section('available-now');
      for (const claim of ['On-device people counting', 'Built-in LTE', 'Cellular coverage is required', 'Over-the-air updates', 'Solar or wired power', 'season or more', 'Weatherproof field enclosure', 'Field tested, not certified', '4 × 4 × 2 inches']) {
        expect(current).toContain(claim);
      }
      expect(current).not.toMatch(/Bluetooth|phone-app|calibration|classification|combined counts/i);
      expect(await section('public-spaces')).toContain('People counting is ready today, using our most mature model');
      expect(await section('public-spaces')).not.toMatch(/pilot/i);
      const trail = await section('trail-organizations');
      expect(trail).toContain('Hiker, cyclist, and equestrian classification is in pilot testing with partners');
      expect(trail).toContain('model is still training, not finished');
      expect(trail).toContain('no field visits are needed to retrieve data');
      expect(trail).toContain('Maintenance visits can still be necessary');
      const roadmap = await section('coming-next');
      for (const claim of ['Not Available Yet', 'Bluetooth and phone-app download', 'longer on-device storage', 'On-site calibration', 'Combining counts across multiple cameras at one site', 'does not yet combine those counts']) {
        expect(roadmap).toContain(claim);
      }
      expect(await section('community-partners')).toContain('active Community Partners, including one going live in January 2027');
    }
  });

  test('explains occupancy and crossings without claiming unique visitors', async ({ page, request }) => {
    await page.goto('/trail-counter');
    const markdown = await (await request.get('/trail-counter.md')).text();
    for (const text of [normalize(await page.locator('#public-spaces').innerText()), markdownSection(markdown, 'public-spaces')]) {
      for (const claim of ['An elevated camera reports how many people are present over time', 'counts crossings for visit totals', 'Entry crossings are not deduplicated unique visitors', 'Repeat crossings count again', 'Many sites use both', 'Occupancy and unique-visitor totals are different', 'choose placement for the metric your funder requires', 'Cameras can move from year to year']) {
        expect(text).toContain(claim);
      }
    }
    await expect(page.locator('#counting-modes .step')).toHaveCount(3);
  });

  test('makes privacy prominent and limits it to confirmed facts', async ({ page, request }) => {
    await page.goto('/trail-counter');
    const privacy = page.locator('.hero-section + section + #privacy');
    await expect(privacy.getByRole('heading', { name: /privacy/i })).toBeVisible();
    const confirmed = 'Families, trail users, and visitors to public spaces need to understand what a camera-based counter does. TrakCount uses on-device AI to process the camera view and count people. Only anonymous counts leave the device.';
    await expect(privacy.locator('p')).toHaveText(confirmed);
    const markdown = await (await request.get('/trail-counter.md')).text();
    expect(markdownSection(markdown, 'privacy')).toContain(confirmed);
    expect(markdownSection(markdown, 'privacy')).not.toMatch(/record|stor|delet|facial|certif|complian/i);
  });

  test('uses the product name and existing route on related surfaces', async ({ page, request, isMobile }) => {
    await page.goto('/');
    await expect(page.locator('#trakcount')).toContainText('TrakCount by Switchback Solutions');
    await expect(page.locator('#trakcount a')).toHaveAttribute('href', '/trail-counter');
    if (isMobile) await page.locator('#hamburger-btn').click();
    const navigation = page.getByRole('navigation', { name: isMobile ? 'Mobile navigation' : 'Main navigation', exact: true });
    await navigation.getByRole('link', { name: 'TrakCount', exact: true }).click();
    await expect(page).toHaveURL(/\/trail-counter\/?$/);
    await expect(page.locator('h1')).toContainText('TrakCount');

    for (const path of ['/trails', '/trails.md', '/work', '/work/trak-count', '/work/trak-count.md', '/llms.txt']) {
      let body: string;
      if (path.endsWith('.md') || path.endsWith('.txt')) {
        const response = await request.get(path);
        expect(response.ok(), path).toBeTruthy();
        body = await response.text();
      } else {
        const response = await page.goto(path);
        expect(response?.ok(), path).toBeTruthy();
        body = await page.locator(path === '/work' ? 'a[href="/work/trak-count"]' : 'main').innerText();
        body += await page.title();
        body += await page.locator('meta[name="description"]').getAttribute('content');
      }
      expect(body, path).toContain('TrakCount');
      expect(body, path).not.toMatch(retiredClaims);
      expect(body, path).toContain('by Switchback Solutions');
    }
  });
});
