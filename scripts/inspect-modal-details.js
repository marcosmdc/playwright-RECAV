const { chromium } = require('playwright');
require('dotenv').config({ quiet: true });

async function login(page, baseURL) {
  await page.goto(`${baseURL}/login`, { waitUntil: 'domcontentloaded' });
  await page.fill('#email', process.env.E2E_EMAIL || '');
  await page.fill('#password', process.env.E2E_PASSWORD || '');
  await page.waitForFunction(() => {
    const b = Array.from(document.querySelectorAll('button')).find((x) => /Ingresar/i.test((x.textContent || '').trim()));
    return Boolean(b && !b.disabled);
  });
  await page.getByRole('button', { name: /Ingresar/i }).click();
  await page.waitForURL((url) => !url.pathname.endsWith('/login'), { timeout: 20000 });
}

(async () => {
  const baseURL = process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:8000';
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  await login(page, baseURL);
  await page.goto(`${baseURL}/agenda/calendario`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /Nueva videoconferencia/i }).click();

  const modal = page.locator('[role="dialog"], .fixed.inset-0').filter({ hasText: 'Nueva videoconferencia' }).first();
  await modal.waitFor({ state: 'visible' });

  const result = await modal.evaluate((root) => {
    const buttons = Array.from(root.querySelectorAll('button')).map((b, i) => ({
      index: i,
      text: (b.textContent || '').replace(/\s+/g, ' ').trim(),
      disabled: b.disabled,
      classes: b.className,
      type: b.getAttribute('type') || '',
      dataTestid: b.getAttribute('data-testid') || ''
    }));

    const selects = Array.from(root.querySelectorAll('select')).map((s, i) => ({
      index: i,
      id: s.id,
      classes: s.className,
      options: Array.from(s.options).slice(0, 6).map((o) => ({ value: o.value, text: (o.textContent || '').trim() })),
      optionsCount: s.options.length,
      prevText: (s.previousElementSibling?.textContent || '').replace(/\s+/g, ' ').trim()
    }));

    const textInputs = Array.from(root.querySelectorAll('input[type="text"], input[type="number"], input[type="date"]')).map((i, idx) => ({
      index: idx,
      type: i.type,
      id: i.id,
      placeholder: i.getAttribute('placeholder') || '',
      classes: i.className,
      prevText: (i.previousElementSibling?.textContent || '').replace(/\s+/g, ' ').trim()
    }));

    const possibleToasts = Array.from(document.querySelectorAll('[role="alert"], .toast, .swal2-container, .notyf, .notification, .alert-success'))
      .map((el) => (el.textContent || '').replace(/\s+/g, ' ').trim())
      .filter(Boolean);

    return { buttons, selects, textInputs, possibleToasts };
  });

  console.log(JSON.stringify(result, null, 2));
  await browser.close();
})();
