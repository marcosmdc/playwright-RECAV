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
  await page.waitForFunction(() => {
    const btn = Array.from(document.querySelectorAll('button')).find((b) => /Ingresar/i.test((b.textContent || '').trim()));
    return Boolean(btn && !btn.disabled);
  });
  await submitButton.click();
  await page.waitForURL((url) => !url.pathname.endsWith('/login'), { timeout: 15000 });

  await page.goto(`${base}/agenda/calendario`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /Nueva videoconferencia/i }).click();

  const modal = page.locator('[role="dialog"], .fixed.inset-0').filter({ hasText: 'Nueva videoconferencia' }).first();
  await modal.waitFor({ state: 'visible' });

  const fields = await modal.evaluate((root) => {
    const list = [];

    const controls = root.querySelectorAll('input, select, textarea');
    controls.forEach((el) => {
      const id = el.id || '';
      let label = '';
      if (id) {
        const lbl = root.querySelector(`label[for="${id}"]`);
        if (lbl) label = (lbl.textContent || '').trim();
      }
      if (!label) {
        const parentLabel = el.closest('label');
        if (parentLabel) label = (parentLabel.textContent || '').trim();
      }

      list.push({
        tag: el.tagName.toLowerCase(),
        id,
        name: el.getAttribute('name') || '',
        type: el.getAttribute('type') || '',
        required: el.required,
        label,
        options: el.tagName.toLowerCase() === 'select' ? Array.from(el.querySelectorAll('option')).map((o) => ({ value: o.value, text: (o.textContent || '').trim() })) : []
      });
    });

    const buttons = Array.from(root.querySelectorAll('button')).map((b) => ({
      text: (b.textContent || '').trim(),
      disabled: b.disabled
    }));

    return { fields: list, buttons };
  });

  console.log(JSON.stringify(modal ? modal && fields : fields, null, 2));
  await browser.close();
})();
