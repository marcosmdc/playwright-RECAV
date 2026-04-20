const { chromium } = require('playwright');
require('dotenv').config();

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  await page.goto(process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:8000/login', {
    waitUntil: 'domcontentloaded'
  });

  await page.fill('#email', process.env.E2E_EMAIL || '');
  await page.fill('#password', process.env.E2E_PASSWORD || '');
  await page.getByRole('button', { name: /Ingresar/i }).click();
  await page.waitForLoadState('networkidle');

  const data = {
    url: page.url(),
    title: await page.title(),
    links: await page.$$eval('a', (items) =>
      items.slice(0, 80).map((a) => ({ text: (a.textContent || '').trim(), href: a.getAttribute('href') || '' }))
    ),
    buttons: await page.$$eval('button, [role="button"]', (items) =>
      items.slice(0, 80).map((b) => (b.textContent || '').trim()).filter(Boolean)
    )
  };

  console.log(JSON.stringify(data, null, 2));
  await browser.close();
})();
