const { chromium } = require('playwright');
require('dotenv').config();

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  const base = process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:8000';
  await page.goto(`${base}/login`, { waitUntil: 'domcontentloaded' });
  await page.fill('#email', process.env.E2E_EMAIL || '');
  await page.fill('#password', process.env.E2E_PASSWORD || '');
  const submitButton = page.getByRole('button', { name: /Ingresar/i });
  await submitButton.waitFor({ state: 'visible' });
  await page.waitForFunction(() => {
    const btn = Array.from(document.querySelectorAll('button')).find((b) => /Ingresar/i.test((b.textContent || '').trim()));
    return Boolean(btn && !btn.disabled);
  });
  await submitButton.click();
  await page.waitForURL((url) => !url.pathname.endsWith('/login'), { timeout: 15000 });
  await page.goto(`${base}/agenda/calendario`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1000);

  const data = {
    url: page.url(),
    headings: await page.$$eval('h1, h2, h3, h4', (items) => items.map((h) => (h.textContent || '').trim()).filter(Boolean)),
    buttons: await page.$$eval('button, [role="button"]', (items) =>
      items.map((b) => ({ text: (b.textContent || '').trim(), id: b.id || '', className: b.className || '' })).filter((x) => x.text)
    ),
    links: await page.$$eval('a', (items) =>
      items.map((a) => ({ text: (a.textContent || '').trim(), href: a.getAttribute('href') || '', id: a.id || '', className: a.className || '' }))
    ),
    inputs: await page.$$eval('input, textarea, select', (items) =>
      items.map((f) => ({
        tag: f.tagName.toLowerCase(),
        name: f.getAttribute('name') || '',
        id: f.id || '',
        type: f.getAttribute('type') || '',
        placeholder: f.getAttribute('placeholder') || ''
      }))
    )
  };

  console.log(JSON.stringify(data, null, 2));
  await browser.close();
})();
