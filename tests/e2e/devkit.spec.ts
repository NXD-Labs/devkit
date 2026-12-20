import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { readFile } from 'node:fs/promises';

test('opens catalog, filters bilingually and uses keyboard palette', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'Tu kit de desarrollo.' })).toBeVisible();
  await expect(page.locator('.tool-card')).toHaveCount(19);
  await page.getByRole('searchbox', { name: 'Filtrar catálogo' }).fill('JSON validator');
  await expect(page.locator('.tool-card')).toHaveCount(1);
  await page.keyboard.press('Control+k');
  const dialog = page.getByRole('dialog', { name: 'Paleta de comandos' });
  await expect(dialog).toBeVisible();
  const search = dialog.getByRole('combobox');
  await search.fill('base64');
  await expect(search).toHaveAttribute('aria-activedescendant', 'command-option-0');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#\/tool\/base64/);
  await expect(page.getByRole('heading', { name: 'Codificador Base64' })).toBeVisible();
  await expect(page).toHaveTitle('Codificador Base64 | DevKit');
  await expect(page.locator('main')).toBeFocused();
});

test('catalog recovers empty filters and missing categories, and mobile navigation restores focus', async ({ page }) => {
  await page.goto('./');
  const filter = page.getByRole('searchbox', { name: 'Filtrar catálogo' });
  await filter.fill('unknown tool');
  await expect(page.locator('.tool-card')).toHaveCount(0);
  await page.getByRole('button', { name: 'Limpiar filtros' }).click();
  await expect(filter).toHaveValue('');
  await expect(page.locator('.tool-card')).toHaveCount(19);
  await page.goto('./#/category/desconocida');
  await expect(page.getByRole('heading', { name: 'Categoría no disponible' })).toBeVisible();
  await expect(page.locator('.tool-card')).toHaveCount(0);
  await page.getByRole('link', { name: 'Volver al catálogo' }).click();
  await page.setViewportSize({ width: 320, height: 800 });
  const menu = page.getByRole('button', { name: 'Abrir navegación' });
  await menu.click();
  const drawer = page.getByRole('dialog', { name: 'Navegación principal' });
  await expect(drawer.getByRole('button', { name: 'Cerrar navegación' })).toBeFocused();
  await expect(page.locator('.main-shell')).toHaveAttribute('inert', '');
  await page.keyboard.press('Escape');
  await expect(menu).toBeFocused();
  await expect(drawer).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('new data converters and URL inspector process and download locally', async ({ page }) => {
  await page.goto('./#/tool/csv-json');
  await page.getByLabel('Entrada', { exact: true }).fill('id,nombre\n001,Ana');
  await page.getByRole('button', { name: 'Convertir a JSON' }).click();
  await expect(page.locator('.editor-output')).toContainText('"id": "001"');
  await page.goto('./#/tool/json-csv');
  await page.getByLabel('Entrada', { exact: true }).fill('[{"id":9007199254740993,"name":"Ana"}]');
  await page.getByLabel('Separador').selectOption({ label: 'Tabulador (TSV)' });
  await page.getByRole('button', { name: 'Convertir a CSV' }).click();
  await expect(page.locator('.editor-output')).toContainText('9007199254740993');
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Descargar resultado' }).click();
  const file = await pending;
  expect(file.suggestedFilename()).toBe('data.tsv');
  expect(await readFile(await file.path(), 'utf8')).toBe('id\tname\r\n9007199254740993\tAna');
  await page.goto('./#/tool/number-base?example=1');
  await expect(page.locator('.editor-output')).toContainText('3735928559');
  await page.goto('./#/tool/url-inspector?example=1');
  await expect(page.locator('.editor-output')).toContainText('"value": "tools"');
});

test('finds the QR generator, previews and downloads SVG and PNG, and validates links', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('searchbox', { name: 'Filtrar catálogo' }).fill('qr enlace');
  await page.getByRole('link', { name: /Generador de códigos QR/ }).click();
  const input = page.getByLabel('Enlace', { exact: true });
  const generate = page.getByRole('button', { name: 'Generar QR' });
  const preview = page.getByRole('img', { name: 'Código QR del enlace' });
  const pngButton = page.getByRole('button', { name: 'Descargar PNG' });
  await expect(pngButton).toBeDisabled();
  await input.fill('https://example.com/ruta?lang=es#inicio');
  await generate.click();
  await expect(preview).toBeVisible();
  await expect(preview).toHaveJSProperty('complete', true);
  expect(await preview.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Descargar SVG' }).click();
  expect((await download).suggestedFilename()).toBe('codigo-qr.svg');

  const pngDownload = page.waitForEvent('download');
  await pngButton.click();
  const pngFile = await pngDownload;
  expect(pngFile.suggestedFilename()).toBe('codigo-qr.png');
  const png = await readFile(await pngFile.path());
  expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  expect(png.readUInt32BE(16)).toBe(1024);
  expect(png.readUInt32BE(20)).toBe(1024);
  const finderColors = await preview.evaluate(async (svg: HTMLImageElement, base64) => {
    const image = new Image();
    image.src = 'data:image/png;base64,' + base64;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = image.naturalWidth;
    const context = canvas.getContext('2d')!;
    context.drawImage(image, 0, 0);
    const source = new DOMParser().parseFromString(decodeURIComponent(svg.src.split(',')[1]), 'image/svg+xml');
    const modules = Number(source.documentElement.getAttribute('viewBox')!.split(' ')[2]);
    const scale = Math.floor(canvas.width / modules);
    const offset = Math.floor((canvas.width - modules * scale) / 2);
    const pixel = (module: number) => offset + module * scale + Math.floor(scale / 2);
    return [0, 4, 5, 6].map(module => Array.from(context.getImageData(pixel(module), pixel(module), 1, 1).data));
  }, png.toString('base64'));
  expect(finderColors).toEqual([
    [255, 255, 255, 255], [0, 0, 0, 255], [255, 255, 255, 255], [0, 0, 0, 255],
  ]);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(pngButton).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

  await input.fill('javascript:alert(1)');
  await expect(preview).toHaveCount(0);
  await expect(pngButton).toBeDisabled();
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
  await page.getByRole('navigation').getByRole('link', { name: 'Inicio' }).click();
  await expect(page.locator('.dashboard-extras')).toBeVisible();
  await expect(page.locator('.dashboard-extras').getByRole('link', { name: 'Codificador Base64' })).toHaveCount(2);
  await page.getByRole('button', { name: /Change language to English/ }).click();
  await page.getByRole('button', { name: 'Change theme' }).click();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page).toHaveTitle('DevKit | Developer tools');
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('never-persist-this');
});

test('color conversion synchronizes the color picker with the result', async ({ page }) => {
  await page.goto('./#/tool/color');
  await page.getByLabel('Entrada', { exact: true }).fill('rgba(255, 0, 0, .5)');
  await page.getByRole('button', { name: 'Convertir color' }).click();
  await expect(page.locator('.editor-output')).toContainText('#FF000080');
  await expect(page.getByLabel('Elegir color')).toHaveValue('#ff0000');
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
