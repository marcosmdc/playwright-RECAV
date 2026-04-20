const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
require('dotenv').config({ quiet: true });

function parseUsersPool(raw) {
  if (!raw) return [];
  return raw
    .split(';')
    .map((item) => item.trim())
    .filter(Boolean)
    .map((pair) => {
      const idx = pair.indexOf(':');
      if (idx === -1) return null;
      const email = pair.slice(0, idx).trim();
      const password = pair.slice(idx + 1).trim();
      if (!email || !password) return null;
      return { email, password };
    })
    .filter(Boolean);
}

function getCredentialsPool() {
  const pool = parseUsersPool(process.env.E2E_USERS || '');
  if (pool.length) return pool;

  if (process.env.E2E_EMAIL && process.env.E2E_PASSWORD) {
    return [{ email: process.env.E2E_EMAIL, password: process.env.E2E_PASSWORD }];
  }

  return [];
}

function pickRandomCredential() {
  const pool = getCredentialsPool();
  if (!pool.length) return null;
  return pool[Math.floor(Math.random() * pool.length)];
}

function appendCreationLog(entry) {
  const logDir = path.resolve(__dirname, '..', 'logs');
  const logFile = path.join(logDir, 'videoconferencias.log');
  fs.mkdirSync(logDir, { recursive: true });
  fs.appendFileSync(logFile, `${JSON.stringify(entry)}\n`, 'utf8');
}

async function selectedText(locator) {
  try {
    if ((await locator.count()) === 0) return '';
    return await locator
      .locator('option:checked')
      .first()
      .textContent()
      .then((t) => (t || '').trim())
      .catch(() => '');
  } catch {
    return '';
  }
}

async function collectEventData(modal) {
  const date = await modal.locator('#agenda-fecha').inputValue().catch(() => '');
  const duration = await modal.locator('input[type="number"]').first().inputValue().catch(() => '');
  const selects = modal.locator('select');

  return {
    dependencia: await selectedText(selects.nth(0)),
    tipo: await selectedText(selects.nth(1)),
    plataforma: await selectedText(selects.nth(2)),
    estado: await selectedText(selects.nth(3)),
    medio: await selectedText(selects.nth(4)),
    fecha: date,
    hora: await selectedText(selects.nth(5)),
    organismo: await selectedText(selects.nth(6)),
    orden: await selectedText(selects.nth(7)),
    departamento: await selectedText(selects.nth(8)),
    dependenciaOrganismo: await selectedText(selects.nth(9)),
    interno: await selectedText(selects.nth(10)),
    duracionMin: duration
  };
}

function isoDate(offsetDays = 1) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

function randomFutureDate(minDays = 1, maxDays = 30) {
  const span = Math.max(1, maxDays - minDays + 1);
  const offset = minDays + Math.floor(Math.random() * span);
  return isoDate(offset);
}

async function selectFirstNonEmpty(selectLocator) {
  const values = await selectLocator.locator('option').evaluateAll((opts) =>
    opts.map((o) => o.value).filter((v) => Boolean(v && v.trim()))
  );
  if (!values.length) return false;
  await selectLocator.selectOption(values[0]);
  return true;
}

async function selectByPreferredTextOrFirst(selectLocator, preferredText) {
  const options = await selectLocator.locator('option').evaluateAll((opts) =>
    opts.map((o) => ({ value: o.value || '', text: (o.textContent || '').trim() }))
  );

  const validOptions = options.filter((o) => o.value.trim() && !/^seleccione/i.test(o.text));
  if (!validOptions.length) return false;

  if (preferredText) {
    const pref = normalizeText(preferredText);
    const found = validOptions.find((o) => normalizeText(o.text).includes(pref));
    if (found) {
      await selectLocator.selectOption(found.value);
      return true;
    }
  }

  const randomOption = validOptions[Math.floor(Math.random() * validOptions.length)];
  await selectLocator.selectOption(randomOption.value);
  return true;
}

async function waitSelectReady(selectLocator, fieldName, timeout = 30000) {
  const start = Date.now();

  while (Date.now() - start < timeout) {
    const count = await selectLocator.count();
    if (count > 0) {
      for (let i = 0; i < count; i++) {
        const el = selectLocator.nth(i);
        const visible = await el.isVisible().catch(() => false);
        const disabled = await el.isDisabled().catch(() => true);
        const options = await el
          .locator('option')
          .evaluateAll((opts) => opts.map((o) => ({ value: (o.value || '').trim(), text: (o.textContent || '').trim() })))
          .catch(() => []);

        const valid = options.filter((o) => o.value && !/^seleccione/i.test(o.text));
        if (visible && !disabled && valid.length > 0) {
          return el;
        }
      }
    }

    await selectLocator.page().waitForTimeout(250);
  }

  throw new Error(`El campo ${fieldName} no quedo listo (habilitado con opciones) dentro del tiempo esperado.`);
}

function normalizeText(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function getSelectByLabel(modal, labelText) {
  const normalized = normalizeText(labelText);
  const regex = new RegExp(escapeRegex(normalized), 'i');

  const byFor = modal.locator('label').filter({ hasText: regex }).first();
  if ((await byFor.count()) > 0) {
    const forId = await byFor.getAttribute('for');
    if (forId) {
      const selectByIdEnabled = modal.locator(`#${forId}:visible:not([disabled])`);
      if ((await selectByIdEnabled.count()) > 0) return selectByIdEnabled.last();

      const selectByIdVisible = modal.locator(`#${forId}:visible`);
      if ((await selectByIdVisible.count()) > 0) return selectByIdVisible.last();
    }
  }

  const withinBlockEnabled = modal.locator(`div:has(label:has-text("${labelText}")) select:visible:not([disabled])`).last();
  if ((await withinBlockEnabled.count()) > 0) return withinBlockEnabled;

  const fallbackVisible = modal.locator(`div:has(label:has-text("${labelText}")) select:visible`).last();
  if ((await fallbackVisible.count()) > 0) return fallbackVisible;

  throw new Error(`No se encontro select para etiqueta: ${labelText}`);
}

async function waitForOptions(selectLocator, minOptions = 2, timeout = 15000) {
  await selectLocator.waitFor({ state: 'visible', timeout });
  await selectLocator.page().waitForFunction(
    ([el, min]) => Boolean(el && el.querySelectorAll('option').length >= min),
    [await selectLocator.elementHandle(), minOptions],
    { timeout }
  );
}

async function selectFirstWhenReady(selectLocator, timeout = 15000) {
  await waitForOptions(selectLocator, 2, timeout);
  const ok = await selectFirstNonEmpty(selectLocator);
  if (!ok) throw new Error('No hay opciones disponibles en un select requerido.');
}

async function selectRequiredField(selectLocator, fieldName, preferredText) {
  const readySelect = await waitSelectReady(selectLocator, fieldName, 35000);

  let selected = '';
  for (let attempt = 1; attempt <= 4; attempt++) {
    const ok = await selectByPreferredTextOrFirst(readySelect, preferredText);
    if (!ok) {
      await readySelect.page().waitForTimeout(300);
      continue;
    }

    await readySelect.page().waitForTimeout(250);
    selected = await readySelect.inputValue();
    if (selected && String(selected).trim()) return;

    await readySelect.page().waitForTimeout(500);
  }

  throw new Error(`Campo obligatorio sin valor luego de seleccionar: ${fieldName}. Valor actual: ${selected || '<vacio>'}`);
}

function shuffle(list) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function randomSearchText() {
  const seeds = ['mar', 'ana', 'juan', 'car', 'gar', 'fer', 'dia', 'ram', 'ale', 'mic'];
  return seeds[Math.floor(Math.random() * seeds.length)];
}

async function getValidOptionValues(selectLocator) {
  return await selectLocator
    .locator('option')
    .evaluateAll((opts) =>
      opts
        .map((o) => ({ value: (o.value || '').trim(), text: (o.textContent || '').trim() }))
        .filter((o) => o.value && !/^seleccione/i.test(o.text))
        .map((o) => o.value)
    );
}

async function tryWaitSelectReady(selectLocator, fieldName, timeout = 8000) {
  try {
    await waitSelectReady(selectLocator, fieldName, timeout);
    return true;
  } catch {
    return false;
  }
}

async function selectRequiredFieldByLabel(modal, fieldName, preferredText) {
  const select = modal.locator(`label:has-text("${fieldName}")`).first().locator('xpath=following::select[1]');

  await selectRequiredField(select, fieldName, preferredText);

  const selectedText = await select
    .locator('option:checked')
    .first()
    .textContent()
    .then((t) => (t || '').trim())
    .catch(() => '');

  if (!selectedText || /^seleccione/i.test(selectedText)) {
    throw new Error(`El campo ${fieldName} quedo con placeholder y no con opcion valida.`);
  }

  await modal.page().waitForTimeout(300);
}

async function getFieldStateByLabel(modal, fieldName) {
  const select = modal.locator(`label:has-text("${fieldName}")`).first().locator('xpath=following::select[1]');
  const visible = await select.isVisible().catch(() => false);
  const disabled = await select.isDisabled().catch(() => false);
  return { select, visible, disabled };
}

async function addOrganismo(modal) {
  const organismoTipo = modal.locator('select').nth(6);
  const organismoOrden = modal.locator('select').nth(7);
  const organismoDepartamento = modal.locator('select').nth(8);
  const organismoDependencia = modal.locator('select').nth(9);

  const tipoReady = await waitSelectReady(organismoTipo, 'Organismo tipo', 35000);
  const tipoValues = shuffle(await getValidOptionValues(tipoReady));
  if (!tipoValues.length) throw new Error('No hay opciones de organismo disponibles para seleccionar.');

  // Nivel 1: Organismo (siempre requerido)
  await tipoReady.selectOption(tipoValues[0]);
  await modal.page().waitForTimeout(700);

  // Niveles dinámicos: en algunos casos hay 1 nivel, en otros 2, 3 o 4.
  // Luego de cada elección, verificamos si el siguiente nivel se habilitó y cargó opciones.
  if (await tryWaitSelectReady(organismoOrden, 'Organismo orden', 7000)) {
    await selectRequiredField(organismoOrden, 'Organismo orden');
    await modal.page().waitForTimeout(700);

    if (await tryWaitSelectReady(organismoDepartamento, 'Organismo departamento', 7000)) {
      await selectRequiredField(organismoDepartamento, 'Organismo departamento');
      await modal.page().waitForTimeout(700);

      if (await tryWaitSelectReady(organismoDependencia, 'Organismo dependencia', 7000)) {
        await selectRequiredField(organismoDependencia, 'Organismo dependencia');
      } else {
        console.log('Organismo: no se habilito nivel Dependencia, se continua con niveles disponibles.');
      }
    } else {
      console.log('Organismo: no se habilito nivel Departamento, se continua con niveles disponibles.');
    }
  } else {
    console.log('Organismo: no se habilito nivel Orden, se continua con un solo nivel.');
  }

  const agregarOrganismoBtn = modal.getByRole('button', { name: /Agregar organismo/i });
  await agregarOrganismoBtn.waitFor({ state: 'visible' });
  await agregarOrganismoBtn.click();
}

async function addInterno(modal) {
  const buscarInternoInput = modal
    .locator('input[placeholder*="Perez"]:visible:not([readonly]), input[placeholder*="ficha"]:visible:not([readonly])')
    .first();
  const internoSelect = modal.locator('select').nth(10);

  if ((await buscarInternoInput.count()) === 0) {
    throw new Error('No hay input editable para buscar internos.');
  }

  const queries = shuffle([randomSearchText(), randomSearchText(), randomSearchText(), 'mar', 'ana', 'juan', 'gar', 'fer']);
  let queryUsada = '';
  let encontrado = false;

  await buscarInternoInput.waitFor({ state: 'visible', timeout: 15000 });

  for (const q of queries) {
    await buscarInternoInput.click();
    await buscarInternoInput.fill('');
    await buscarInternoInput.fill(q);

    // Sacar foco del buscador para disparar carga de resultados.
    await buscarInternoInput.press('Tab').catch(() => null);
    await modal.page().mouse.click(12, 12).catch(() => null);
    await modal.page().waitForTimeout(1400);

    if (await tryWaitSelectReady(internoSelect, 'Interno', 9000)) {
      // Sin preferredText => seleccion aleatoria dentro del select.
      await selectRequiredField(internoSelect, 'Interno');
      queryUsada = q;
      encontrado = true;
      break;
    }
  }

  if (!encontrado) throw new Error('No se encontro un interno para seleccionar tras busqueda aleatoria.');
  console.log(`Interno seleccionado con texto random: "${queryUsada}"`);

  const agregarInternoBtn = modal.getByRole('button', { name: /Agregar interno/i });
  await agregarInternoBtn.waitFor({ state: 'visible' });
  await agregarInternoBtn.click();
}

async function waitSuccessToast(page, timeout = 10000) {
  const ok = await page.waitForFunction(() => {
    const successRegex = /(guardad|guardado|cread|exito|éxito|correctamente)/i;
    const hintsRegex = /(toast|alert|swal|notyf|notification|snackbar)/i;

    const isVisible = (el) => {
      const style = window.getComputedStyle(el);
      return style && style.visibility !== 'hidden' && style.display !== 'none' && Number(style.opacity || '1') > 0;
    };

    const candidates = Array.from(document.querySelectorAll('body *')).filter((el) => {
      const cls = `${el.className || ''} ${el.id || ''} ${el.getAttribute('role') || ''} ${el.getAttribute('aria-live') || ''}`;
      const txt = (el.textContent || '').trim();
      return txt.length > 0 && txt.length < 300 && isVisible(el) && (hintsRegex.test(cls) || successRegex.test(txt));
    });

    return candidates.some((el) => successRegex.test((el.textContent || '').trim()));
  }, { timeout });

  if (!ok) throw new Error('No se detecto toast/mensaje visible de guardado exitoso.');
}

async function login(page, baseURL) {
  const cred = pickRandomCredential();
  if (!cred) {
    throw new Error('No hay credenciales configuradas. Usa E2E_USERS o E2E_EMAIL/E2E_PASSWORD.');
  }

  await page.goto(`${baseURL}/login`, { waitUntil: 'domcontentloaded' });
  await page.fill('#email', cred.email);
  await page.fill('#password', cred.password);

  const loginButton = page.getByRole('button', { name: /Ingresar/i });
  await page.waitForFunction(() => {
    const button = Array.from(document.querySelectorAll('button')).find((b) => /Ingresar/i.test((b.textContent || '').trim()));
    return Boolean(button && !button.disabled);
  });
  await loginButton.click();
  await page.waitForURL((url) => !url.pathname.endsWith('/login'), { timeout: 20000 });
  console.log(`Sesion iniciada con: ${cred.email}`);
  return cred;
}

(async () => {
  const baseURL = process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:8000';
  const keepOpen = process.env.E2E_KEEP_OPEN !== '0';
  const browser = await chromium.launch({ headless: false, slowMo: 200 });
  const context = await browser.newContext();
  const page = await context.newPage();
  let cred = null;
  let eventData = null;

  try {
    cred = await login(page, baseURL);
    await page.getByRole('link', { name: /Calendario/i }).click();
    await page.waitForURL(/\/agenda\/calendario$/);

    await page.getByRole('button', { name: /Nueva videoconferencia/i }).click();

    const modal = page.locator('[role="dialog"], .fixed.inset-0').filter({ hasText: 'Nueva videoconferencia' }).first();
    await modal.waitFor({ state: 'visible' });
    await page.waitForTimeout(1200);

    const dependenciaState = await getFieldStateByLabel(modal, 'Dependencia');
    if (dependenciaState.visible && dependenciaState.disabled) {
      console.log('Dependencia bloqueada por rol general: se omite seleccion.');
    } else {
      await selectRequiredFieldByLabel(modal, 'Dependencia');
    }
    await selectRequiredFieldByLabel(modal, 'Tipo');
    await selectRequiredFieldByLabel(modal, 'Plataforma');
    await selectRequiredFieldByLabel(modal, 'Estado');
    await selectRequiredFieldByLabel(modal, 'Medio');

    const fecha = process.env.E2E_EVENT_DATE || randomFutureDate(1, 30);
    await modal.locator('#agenda-fecha').fill(fecha);
    console.log(`Fecha seleccionada: ${fecha}`);

    const duracionInput = modal.locator('input[type="number"]').first();
    if ((await duracionInput.count()) > 0) {
      await duracionInput.fill(process.env.E2E_EVENT_DURATION || '60');
    }

    const horaSelect = modal.locator('#agenda-hora');
    const horaEnabled = await horaSelect.isEnabled().catch(() => false);
    if (horaEnabled) {
      await page.waitForFunction(() => {
        const el = document.querySelector('#agenda-hora');
        return Boolean(el && !el.disabled && el.querySelectorAll('option').length > 1);
      }, null, { timeout: 15000 });
      await selectFirstNonEmpty(horaSelect);
    } else {
      console.log('Hora deshabilitada para este rol/contexto: se omite seleccion de hora.');
    }

    await addOrganismo(modal);
    await addInterno(modal);

    eventData = await collectEventData(modal);

    await modal.getByRole('button', { name: /^Guardar$/i }).click();
    await waitSuccessToast(page, 12000);
    console.log('Toast de guardado detectado correctamente.');
    appendCreationLog({
      timestamp: new Date().toISOString(),
      status: 'success',
      usuario: cred.email,
      ...eventData
    });
    console.log('Registro agregado en logs/videoconferencias.log');

    let modalClosed = false;
    try {
      await modal.waitFor({ state: 'hidden', timeout: 10000 });
      modalClosed = true;
    } catch {
      modalClosed = false;
    }

    if (!modalClosed) {
      const visibleErrors = await modal
        .locator('.text-red-600, .text-danger, .invalid-feedback, [role="alert"]')
        .allInnerTexts()
        .then((t) => t.map((x) => x.trim()).filter(Boolean));
      console.log('No se pudo confirmar cierre del modal. Posibles mensajes:', visibleErrors);
    } else {
      console.log('Evento creado (modal cerrado).');
    }

    if (keepOpen) {
      console.log('El navegador quedara abierto. Cierra la ventana manualmente cuando termines.');
      await page.pause();
    } else {
      await browser.close();
    }
  } catch (error) {
    console.error('Fallo en flujo calendario:', error.message);
    appendCreationLog({
      timestamp: new Date().toISOString(),
      status: 'failure',
      usuario: cred?.email || 'sin-login',
      error: error.message,
      ...(eventData || {})
    });
    console.log('Fallo registrado en logs/videoconferencias.log');
    process.exitCode = 1;
    if (keepOpen) {
      console.log('Dejo el navegador abierto para inspeccion manual.');
      await page.pause();
    } else {
      await browser.close();
    }
  }
})();
