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

async function dumpSelects(modal, label) {
  const rows = await modal.evaluate((root) => {
    const all = Array.from(root.querySelectorAll('select'));
    const visible = all.filter((s) => {
      const st = window.getComputedStyle(s);
      return st.display !== 'none' && st.visibility !== 'hidden' && Number(st.opacity || '1') > 0;
    });
    return visible.map((s, i) => {
      const options = Array.from(s.options).map((o) => ({ value: o.value, text: (o.textContent || '').trim() }));
      return {
        i,
        id: s.id || '',
        disabled: s.disabled,
        selected: s.value,
        selectedText: (s.selectedOptions?.[0]?.textContent || '').trim(),
        optionsCount: options.length,
        optionsTop: options.slice(0, 8)
      };
    });
  });
  console.log(`\n=== ${label} ===`);
  console.log(JSON.stringify(rows, null, 2));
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
  await page.waitForTimeout(1500);

  await dumpSelects(modal, 'inicial');

  const visible = modal.locator('select').filter({ has: modal.locator('option', { hasText: /Seleccione/i }) });
  const dep = modal.locator('select').first();
  if (!(await dep.isDisabled().catch(() => true))) {
    const depVals = await dep.locator('option').evaluateAll((opts) => opts.map((o) => o.value).filter(Boolean));
    if (depVals.length) await dep.selectOption(depVals[0]);
  }

  const tipo = modal.locator('select').nth(1);
  const tipoVals = await tipo.locator('option').evaluateAll((opts) => opts.map((o) => o.value).filter(Boolean));
  if (tipoVals.length) await tipo.selectOption(tipoVals[0]);

  const plat = modal.locator('select').nth(2);
  const platVals = await plat.locator('option').evaluateAll((opts) => opts.map((o) => o.value).filter(Boolean));
  if (platVals.length) await plat.selectOption(platVals[0]);

  const est = modal.locator('select').nth(3);
  const estVals = await est.locator('option').evaluateAll((opts) => opts.map((o) => o.value).filter(Boolean));
  if (estVals.length) await est.selectOption(estVals[0]);

  await page.waitForTimeout(1200);
  await dumpSelects(modal, 'despues de campos principales');

  const fecha = new Date();
  fecha.setDate(fecha.getDate() + 1);
  const iso = fecha.toISOString().slice(0, 10);
  await modal.locator('#agenda-fecha').fill(iso);
  await page.waitForTimeout(1500);

  const hora = modal.locator('#agenda-hora');
  const horaVals = await hora.locator('option').evaluateAll((opts) => opts.map((o) => o.value).filter(Boolean));
  if (horaVals.length) {
    await hora.selectOption(horaVals[0]);
  }

  await page.waitForTimeout(1800);
  await dumpSelects(modal, 'despues de fecha y hora');

  await browser.close();
})();
