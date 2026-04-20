const { expect } = require('@playwright/test');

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

function isPlaceholderCredential() {
  const current = pickRandomCredential();
  const email = current?.email || '';
  const password = current?.password || '';
  return /example\.test$/i.test(email) || /fictici/i.test(email) || /fictici/i.test(password);
}

const hasCredentials = getCredentialsPool().length > 0 && !isPlaceholderCredential();

async function login(page) {
  const current = pickRandomCredential();
  if (!current) {
    throw new Error('No hay credenciales configuradas. Usa E2E_USERS o E2E_EMAIL/E2E_PASSWORD.');
  }

  await page.goto('/login');
  await page.fill('#email', current.email);
  await page.fill('#password', current.password);

  const submitButton = page.getByRole('button', { name: /Ingresar/i });
  await expect(submitButton).toBeEnabled({ timeout: 10000 });
  await submitButton.click();

  const loginUrlRegex = /\/login$/;
  try {
    await expect(page).not.toHaveURL(loginUrlRegex, { timeout: 15000 });
  } catch {
    const errorText = await page
      .locator('[role="alert"], .alert, .invalid-feedback, .text-danger, .error, .errors')
      .allInnerTexts()
      .then((items) => items.map((s) => s.trim()).filter(Boolean).join(' | '));

    throw new Error(
      `No se pudo iniciar sesion. La app sigue en /login. ` +
        `Revisa E2E_USERS o E2E_EMAIL/E2E_PASSWORD, o bloqueo adicional (captcha/2FA). ` +
        `Detalle UI: ${errorText || 'sin mensaje visible'}`
    );
  }
}

module.exports = {
  hasCredentials,
  login
};
