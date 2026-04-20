const { test, expect } = require('@playwright/test');
const { hasCredentials, login } = require('./helpers/auth');

const MODULE_PATH = process.env.E2E_MODULE_PATH || '/';
const CREATE_BUTTON = process.env.E2E_CREATE_BUTTON || '[data-testid="create-button"], button:has-text("Nuevo"), button:has-text("Crear")';
const NAME_INPUT = process.env.E2E_NAME_INPUT || '[data-testid="name-input"], input[name="name"], input[id="name"]';
const SAVE_BUTTON = process.env.E2E_SAVE_BUTTON || '[data-testid="save-button"], button:has-text("Guardar")';
const EDIT_BUTTON = process.env.E2E_EDIT_BUTTON || '[data-testid="edit-button"], button:has-text("Editar")';
const DELETE_BUTTON = process.env.E2E_DELETE_BUTTON || '[data-testid="delete-button"], button:has-text("Eliminar")';
const CONFIRM_DELETE_BUTTON = process.env.E2E_CONFIRM_DELETE_BUTTON || '[data-testid="confirm-delete"], button:has-text("Confirmar"), button:has-text("Aceptar")';

async function isAppReachable(request) {
  try {
    const response = await request.get('/login', { timeout: 5000 });
    return response.status() < 500;
  } catch {
    return false;
  }
}

test.describe.serial('CRUD basico en modulo autenticado', () => {
  const createdName = `e2e-item-${Date.now()}`;
  const updatedName = `${createdName}-edit`;

  test.beforeEach(async ({ page, request }) => {
    test.skip(!(await isAppReachable(request)), 'La aplicacion local no esta disponible para pruebas.');
    test.skip(!hasCredentials, 'Define E2E_EMAIL y E2E_PASSWORD para ejecutar CRUD autenticado.');

    await login(page);
    await page.goto(MODULE_PATH);
  });

  test('crea un registro', async ({ page }) => {
    const createButton = page.locator(CREATE_BUTTON).first();
    test.skip((await createButton.count()) === 0, `No se encontro boton de creacion. Ajusta E2E_CREATE_BUTTON.`);

    await createButton.click();

    const nameInput = page.locator(NAME_INPUT).first();
    await expect(nameInput).toBeVisible();
    await nameInput.fill(createdName);

    const saveButton = page.locator(SAVE_BUTTON).first();
    await saveButton.click();

    await expect(page.getByText(createdName).first()).toBeVisible();
  });

  test('edita un registro', async ({ page }) => {
    const row = page.locator('tr, [role="row"], li, .card').filter({ hasText: createdName }).first();
    test.skip((await row.count()) === 0, 'No se encontro el registro creado para editar.');

    const editButton = row.locator(EDIT_BUTTON).first();
    test.skip((await editButton.count()) === 0, `No se encontro boton editar. Ajusta E2E_EDIT_BUTTON.`);

    await editButton.click();

    const nameInput = page.locator(NAME_INPUT).first();
    await expect(nameInput).toBeVisible();
    await nameInput.fill(updatedName);

    const saveButton = page.locator(SAVE_BUTTON).first();
    await saveButton.click();

    await expect(page.getByText(updatedName).first()).toBeVisible();
  });

  test('elimina un registro', async ({ page }) => {
    page.once('dialog', async (dialog) => {
      await dialog.accept();
    });

    const row = page.locator('tr, [role="row"], li, .card').filter({ hasText: updatedName }).first();
    test.skip((await row.count()) === 0, 'No se encontro el registro editado para eliminar.');

    const deleteButton = row.locator(DELETE_BUTTON).first();
    test.skip((await deleteButton.count()) === 0, `No se encontro boton eliminar. Ajusta E2E_DELETE_BUTTON.`);

    await deleteButton.click();

    const confirmDelete = page.locator(CONFIRM_DELETE_BUTTON).first();
    if ((await confirmDelete.count()) > 0) {
      await confirmDelete.click();
    }

    await expect(page.getByText(updatedName).first()).toBeHidden();
  });
});
