const { test, expect } = require('@playwright/test');
const { hasCredentials, login } = require('./helpers/auth');

async function isAppReachable(request) {
  try {
    const response = await request.get('/login', { timeout: 5000 });
    return response.status() < 500;
  } catch {
    return false;
  }
}

test.describe('Flujos de autenticacion', () => {
  test.beforeEach(async ({ request }) => {
    test.skip(!(await isAppReachable(request)), 'La aplicacion local no esta disponible para pruebas.');
  });

  test('redirige la raiz al login', async ({ page }) => {
    const response = await page.goto('/');

    expect(response).not.toBeNull();
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole('heading', { name: /Bienvenido al Sistema de Registro/i })).toBeVisible();
  });

  test('valida campos requeridos en login', async ({ page }) => {
    await page.goto('/login');

    const email = page.locator('#email');
    const password = page.locator('#password');

    expect(await email.evaluate((input) => input.required)).toBeTruthy();
    expect(await password.evaluate((input) => input.required)).toBeTruthy();

    await page.getByRole('button', { name: /Ingresar/i }).click();

    expect(await email.evaluate((input) => input.matches(':invalid'))).toBeTruthy();
    expect(await password.evaluate((input) => input.matches(':invalid'))).toBeTruthy();
    await expect(page).toHaveURL(/\/login$/);
  });

  test('navega a recuperar contrasena y vuelve a login', async ({ page }) => {
    await page.goto('/forgot-password');

    await expect(page).toHaveURL(/\/forgot-password$/);
    await expect(page.getByRole('heading', { name: /Recuperar/i })).toBeVisible();

    await page.locator('a[href$="/login"]').first().click();
    await expect(page).toHaveURL(/\/login$/);
  });

  test('valida email en formulario de recuperacion', async ({ page }) => {
    await page.goto('/forgot-password');

    const email = page.locator('#email');
    expect(await email.evaluate((input) => input.required)).toBeTruthy();

    await email.fill('correo-invalido');
    await page.getByRole('button', { name: /Enviar email/i }).click();

    expect(await email.evaluate((input) => input.matches(':invalid'))).toBeTruthy();
    await expect(page).toHaveURL(/\/forgot-password$/);
  });

  test('permite iniciar sesion con credenciales reales', async ({ page }) => {
    test.skip(!hasCredentials, 'Define E2E_EMAIL y E2E_PASSWORD para ejecutar este flujo.');
    await login(page);
  });
});
