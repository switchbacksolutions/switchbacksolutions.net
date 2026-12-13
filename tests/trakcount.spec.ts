import { test, expect } from '@playwright/test';

const normalize = (text: string) => text.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();
const retiredClaims = /Trak Count|battery[ -]powered|IP67|waterproof|submersi(?:on|ble)|open hardware|fraction of (?:the |what)|grant-ready reports|export (?:usage|data|reports)|\bCSV\b|\d+%|no photos|no tracking|no personally identifiable|facial recognition|GDPR|seeking pilot|become a pilot|2[–-]3 organizations|early access pricing/i;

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
    await expect(page.locator('main a[href="/contact?about=trakcount"]')).toHaveCount(3);
    expect(markdown).toContain('[Become a Community Partner](https://www.switchbacksolutions.net/contact?about=trakcount)');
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

  test('explains standard privacy and the pilot exception with an accessible policy notice', async ({ page, request }) => {
    await page.goto('/trail-counter');
    const privacy = page.locator('.hero-section + section + #privacy');
    await expect(privacy.getByRole('heading', { name: /privacy/i })).toBeVisible();
    const markdown = await (await request.get('/trail-counter.md')).text();
    for (const text of [normalize(await privacy.innerText()), markdownSection(markdown, 'privacy')]) {
      for (const claim of ['Is this a Flock camera?', 'No. This is TrakCount by Switchback Solutions', 'does not use face recognition or track individuals', 'images are processed on the device', 'few seconds needed to count', 'No video is streamed or stored', 'Only anonymous counts are sent', 'Pilot/data-partner sites may retain images under a written privacy agreement solely to improve the model']) {
        expect(text).toContain(claim);
      }
      expect(text).not.toMatch(/GDPR|certif|compliant|never.*images/i);
    }
    const policy = privacy.getByRole('link', { name: 'TrakCount privacy policy — coming' });
    await expect(policy).toHaveAttribute('href', '#privacy-policy-pending');
    await policy.click();
    const pending = page.getByRole('note', { name: 'Privacy policy pending' });
    await expect(pending).toBeInViewport();
    await expect(pending).toBeFocused();
    await expect(pending).toContainText('not published yet');
    expect(markdown).toContain('[TrakCount privacy policy — coming](#privacy-policy-pending)');
    expect(markdownSection(markdown, 'privacy-policy-pending')).toContain('not published yet');
  });

  test('distinguishes the current offer, optional pilot, and future pricing', async ({ page, request }) => {
    await page.goto('/trail-counter');
    const markdown = await (await request.get('/trail-counter.md')).text();
    for (const text of [normalize(await page.locator('#community-partners').innerText()), markdownSection(markdown, 'community-partners')]) {
      const current = text.split('Current Offer for Early Customers')[1].split('Optional Free')[0];
      expect(current).toContain('one year of service');
      expect(current).toContain('first device is free, a $400 value');
      expect(current).toContain('Additional devices are $200 each');
      const pilot = text.split('Optional Free 3-Month Data-Partner Pilot')[1].split('Standard Pricing')[0];
      for (const claim of ['limited availability', 'written privacy agreement', 'retain images solely to improve the model', 'Taking part is optional']) {
        expect(pilot).toContain(claim);
      }
      const future = text.split('Standard Pricing — Coming')[1];
      expect(future).toContain('about $400 per device plus a monthly service fee');
      expect(future).toContain('covering cellular, the dashboard, and updates');
      expect(future).toContain('Volume discounts are planned');
      expect(future).toContain('future pricing is separate from the current Community Partner offer');
      expect(future).toContain('monthly service amount is not yet confirmed');
      expect(text).not.toMatch(/\$\d+\s*(?:\/\s*(?:mo|month)|per month|monthly)/i);
    }
    await expect(page.getByRole('link', { name: /Become a Community Partner/ })).toHaveAttribute('href', '/contact?about=trakcount');
  });

  test('answers all nine FAQs without inventing operating guarantees', async ({ page, request }) => {
    await page.goto('/trail-counter');
    const markdown = await (await request.get('/trail-counter.md')).text();
    const faq = page.locator('#faq');
    const answers = [
      ['What if there is no cell signal?', ['requires cellular coverage', 'coming, not available now']],
      ['How does it get power in shade?', ['assess solar exposure', 'Wired power is an option']],
      ['What about winter and snow?', ['spring-to-fall installs', 'assess power, snow, and the camera view']],
      ['Who owns the data?', ['Customers own their data', 'written privacy agreement']],
      ['Do we need land-manager or property-owner permission?', ['responsible for site permission and local privacy rules', 'help with the paperwork']],
      ['Is this a surveillance camera?', ['does not use face recognition or track individuals', 'Pilot/data-partner sites may retain images']],
      ['How is occupancy different from visitor totals?', ['Repeat crossings count again', 'not deduplicated unique-visitor totals']],
      ['Can we use it indoors?', ['indoor entry counting', 'assess camera placement, power, and cellular coverage']],
      ['Can we use it internationally?', ['right cellular modem for your country', 'assess cellular coverage']],
    ] as const;
    await expect(faq.getByRole('heading', { level: 3 })).toHaveCount(9);
    for (const [question, claims] of answers) {
      const heading = faq.getByRole('heading', { name: question, exact: true });
      await expect(heading).toBeVisible();
      const htmlAnswer = normalize(await heading.locator('xpath=following-sibling::p[1]').innerText());
      expect(markdown).toContain(`### ${question}`);
      const markdownAnswer = normalize(markdown.split(`### ${question}`)[1].split('\n##')[0]);
      for (const claim of claims) {
        expect(htmlAnswer).toContain(claim);
        expect(markdownAnswer).toContain(claim);
      }
    }
    expect(await faq.innerText()).not.toMatch(/unlimited|all weather|year.round|IP67|certified for|works everywhere/i);
  });

  test('shows practical examples and the mount-count-dashboard sequence', async ({ page, request }) => {
    await page.goto('/trail-counter');
    const markdown = await (await request.get('/trail-counter.md')).text();
    await expect(page.locator('#trail-organizations')).toContainText('pump track drop-in');
    await expect(page.locator('#trail-organizations')).toContainText('repeated laps are part of the total');
    await expect(page.locator('#public-spaces')).toContainText('open-air art space');
    await expect(page.locator('#public-spaces')).toContainText('building entrance could count crossings');
    await expect(page.locator('#how-it-works .step strong')).toHaveText(['Mount', 'Count on the Device', 'Use the Dashboard']);
    for (const claim of ['Mount', 'Count on the Device', 'Use the Dashboard', 'written privacy agreement']) {
      expect(markdownSection(markdown, 'how-it-works')).toContain(claim);
    }
  });

  test('uses the product name and existing route on related surfaces', async ({ page, request }) => {
    await page.goto('/trail-counter');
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
      if (path !== '/work') {
        expect(body, path).toContain('In standard operation, only anonymous counts leave the device');
        expect(body, path).toContain('Pilot/data-partner sites may retain images under a written privacy agreement solely to improve the model');
      }
    }
  });

  test('marks every contact link on TrakCount pages and no others', async ({ page, request }) => {
    for (const [path, expected] of [['/trail-counter', '/contact?about=trakcount'], ['/work/trak-count', '/contact?about=trakcount'], ['/trail-websites', '/contact'], ['/about', '/contact']]) {
      await page.goto(path);
      const links = await page.locator('a[href*="/contact"]').evaluateAll((all) => all.map((link) => link.getAttribute('href')));
      expect(links.length, path).toBeGreaterThan(2);
      expect(new Set(links), path).toEqual(new Set([expected]));
    }
    for (const path of ['/trail-counter.md', '/work/trak-count.md']) {
      const links = (await (await request.get(path)).text()).match(/\/contact[^)\s]*/g);
      expect(new Set(links), path).toEqual(new Set(['/contact?about=trakcount']));
    }
    expect(await (await request.get('/llms.txt')).text()).toContain('[Become a Community Partner](https://switchbacksolutions.net/contact?about=trakcount)');
  });
});
