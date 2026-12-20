import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('opens catalog, filters bilingually and uses keyboard palette', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'Tu kit de desarrollo.' })).toBeVisible();
  await expect(page.locator('.tool-card')).toHaveCount(15);
  await page.getByRole('searchbox', { name: 'Filtrar catálogo' }).fill('JSON validator');
  await expect(page.locator('.tool-card')).toHaveCount(1);
  await page.keyboard.press('Control+k');
  const dialog = page.getByRole('dialog', { name: 'Paleta de comandos' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('searchbox').fill('base64');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#\/tool\/base64/);
  await expect(page.getByRole('heading', { name: 'Codificador Base64' })).toBeVisible();
});

test('finds the QR generator, previews and downloads an SVG, and validates links', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('searchbox', { name: 'Filtrar catálogo' }).fill('qr enlace');
  await page.getByRole('link', { name: /Generador de códigos QR/ }).click();
  const input = page.getByLabel('Enlace', { exact: true });
  const generate = page.getByRole('button', { name: 'Generar QR' });
  const preview = page.getByRole('img', { name: 'Código QR del enlace' });
  await input.fill('https://example.com/ruta?lang=es#inicio');
  await generate.click();
  await expect(preview).toBeVisible();
  await expect(preview).toHaveJSProperty('complete', true);
  expect(await preview.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Descargar resultado' }).click();
  expect((await download).suggestedFilename()).toBe('codigo-qr.svg');
  await input.fill('javascript:alert(1)');
  await expect(preview).toHaveCount(0);
  await generate.click();
  await expect(page.getByRole('status')).toContainText('Introduce un enlace válido');
});

test('formats JSON, validates bad input, imports and downloads text', async ({ page }) => {
  await page.goto('./#/tool/json-format');
  const input = page.getByLabel('Entrada', { exact: true });
  await input.fill('{"n":12,"x":[true,false]}');
  await page.keyboard.press('Control+Enter');
  await expect(page.locator('.editor-output')).toContainText('"n": 12');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Descargar resultado' }).click();
  expect((await download).suggestedFilename()).toBe('devkit.json');
  await input.fill('{ broken');
  await page.getByRole('button', { name: 'Procesar JSON' }).click();
  await expect(page.getByRole('status')).toContainText('JSON no válido');
  const fileChooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Importar archivo' }).click();
  await (await fileChooser).setFiles({ name: 'input.json', mimeType: 'application/json', buffer: Buffer.from('{"import":true}') });
  await expect(input).toHaveValue('{"import":true}');
  await page.getByLabel('Operación').selectOption('minify');
  await page.getByRole('button', { name: 'Procesar JSON' }).click();
  await expect(page.locator('.editor-output')).toHaveText('{"import":true}');
});

test('large files are rejected and Regex worker executes from Pages base path', async ({ page }) => {
  await page.goto('./#/tool/regex');
  await page.getByRole('button', { name: 'Cargar ejemplo' }).click();
  await page.getByRole('button', { name: 'Buscar coincidencias' }).click();
  await expect(page.locator('.editor-output')).toContainText('2026');
  await page.getByLabel('Patrón').fill('[');
  await page.getByRole('button', { name: 'Buscar coincidencias' }).click();
  await expect(page.getByRole('status')).toContainText('Regex no válidos');
  await page.locator('input[type=file]').setInputFiles({
    name: 'large.txt', mimeType: 'text/plain', buffer: Buffer.alloc(1024 * 1024 + 1, 'x'),
  });
  await expect(page.getByRole('status')).toContainText('supera 1 MiB');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Evaluador Regex' })).toBeVisible();
});

test('favorites, history and preferences persist without input content', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Añadir a favoritos · Formateador JSON' }).click();
  await page.getByRole('button', { name: 'Añadir a favoritos · Codificador Base64' }).click();
  await page.getByRole('navigation').getByRole('link', { name: 'Favoritos' }).click();
  await page.getByRole('button', { name: 'Mover arriba · Codificador Base64' }).click();
  await expect(page.locator('.row-item a').first()).toHaveText('Codificador Base64');
  await page.locator('.row-item a').first().click();
  await page.getByLabel('Entrada', { exact: true }).fill('never-persist-this');
  await page.getByRole('button', { name: 'Procesar', exact: true }).click();
  await expect(page.locator('.editor-output')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Entrada', { exact: true })).toHaveValue('');
  await page.getByRole('navigation').getByRole('link', { name: 'Recientes' }).click();
  await expect(page.locator('.recent-row').first()).toContainText('Codificador Base64');
  await page.getByRole('button', { name: /Change language to English/ }).click();
  await page.getByRole('button', { name: 'Change theme' }).click();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('never-persist-this');
});

test('Markdown preview escapes embedded HTML and blocks inline images', async ({ page }) => {
  await page.goto('./#/tool/markdown');
  await page.getByLabel('Entrada', { exact: true }).fill('# Hola\n\n<img src="https://example.com/ping">\n\n![x](https://example.com/one.png)\n\n[x](javascript:void%280%29)');
  await page.getByRole('button', { name: 'Previsualizar' }).click();
  await expect(page.locator('.markdown-preview').getByRole('heading', { name: 'Hola' })).toBeVisible();
  await expect(page.locator('.markdown-preview img')).toHaveCount(0);
  await expect(page.locator('.markdown-preview [href^="javascript:"]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Ver HTML' }).click();
  await expect(page.locator('.editor-output')).toContainText('&lt;img');
});

test('dashboard and editor pass automated accessibility rules and fit mobile', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'Tu kit de desarrollo.' })).toBeVisible();
  const accessibility = () => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect((await accessibility()).violations).toEqual([]);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Abrir navegación' }).click();
  await page.getByRole('navigation').getByRole('link', { name: 'Seguridad' }).click();
  await page.getByRole('link', { name: /Generador de contraseñas/ }).click();
  await expect(page.getByRole('heading', { name: 'Generador de contraseñas' })).toBeVisible();
  await page.getByRole('button', { name: 'Generar contraseña' }).click();
  await expect(page.locator('.editor-output')).toHaveText(/^.{24}$/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  expect((await accessibility()).violations).toEqual([]);
});
