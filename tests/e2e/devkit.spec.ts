import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tools } from '../../src/app/core/catalog';

test('opens catalog, filters bilingually and uses keyboard palette', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'Tu kit de desarrollo.' })).toBeVisible();
  await expect(page.locator('.tool-card')).toHaveCount(34);
  await page.getByRole('searchbox', { name: 'Filtrar catálogo' }).fill('JSON validator');
  await expect(page.locator('.tool-card')).toHaveCount(2);
  await expect(page.getByRole('heading',{name:'Validador JSON',exact:true})).toBeVisible();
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
  await expect(page.locator('.tool-card')).toHaveCount(34);
  await page.getByRole('combobox',{name:'Vista',exact:true}).selectOption('compact');
  await expect(page.locator('.compact-grid')).toBeVisible();
  await page.getByRole('combobox',{name:'Vista',exact:true}).selectOption('categories');
  await expect(page.locator('.catalog-group-title')).toHaveCount(8);
  await page.getByRole('combobox',{name:'Vista',exact:true}).selectOption('grid');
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
  await page.goto('./#/tool/qr-reader');
  await page.locator('input[type=file]').setInputFiles({ name: 'qr.png', mimeType:'image/png', buffer:png });
  await page.getByRole('button',{name:'Leer QR'}).click();
  await expect(page.locator('.editor-output')).toHaveText('https://example.com/ruta?lang=es#inicio');
});

test('schema and SQLite workers validate, query and export locally', async ({page}) => {
  await page.goto('./#/tool/json-schema?example=1');
  await expect(page.locator('.editor-output')).toContainText('"valid": true');
  await page.goto('./#/tool/sqlite?example=1');
  await expect(page.locator('.editor-output')).toContainText('DevKit',{timeout:15000});
  const pending=page.waitForEvent('download');
  await page.getByRole('button',{name:'Base de datos'}).click();
  const file=await pending;
  expect(file.suggestedFilename()).toBe('devkit.sqlite');
  const bytes=await readFile(await file.path());
  expect(bytes.subarray(0,16).toString()).toBe('SQLite format 3\0');
  await page.goto('./#/tool/sqlite');
  await page.getByLabel('Consulta SQL',{exact:true}).fill('SELECT * FROM data;');
  await page.locator('input[type=file]').first().setInputFiles({name:'data.csv',mimeType:'text/csv',buffer:Buffer.from('id,name\n001,Ana')});
  await page.getByRole('button',{name:'Ejecutar SQL'}).click();
  await expect(page.locator('.editor-output')).toContainText('"001"',{timeout:15000});
});

test('file hashing and REST explicit request work', async ({page}) => {
  await page.goto('./#/tool/file-hash');
  await page.getByLabel('Hash esperado (opcional)',{exact:true}).fill('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  await page.locator('input[type=file]').first().setInputFiles({name:'file.bin',mimeType:'application/octet-stream',buffer:Buffer.from('abc')});
  await page.getByRole('button',{name:'Verificar archivo'}).click();
  await expect(page.locator('.editor-output')).toContainText('"matches": true');
  let requests=0;
  const server=createServer((_request,response)=>{requests++;response.writeHead(200,{'access-control-allow-origin':'*','content-type':'text/plain'});response.end('hello');});
  await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));
  try {
    const address=server.address(); if (!address || typeof address==='string') throw Error('Missing fixture address');
    await page.goto('./#/tool/rest?example=1');
    await expect(page.locator('.editor-output')).toHaveCount(0);
    expect(requests).toBe(0);
    await page.getByLabel('URL de destino',{exact:true}).fill(`http://127.0.0.1:${address.port}/hello`);
    await page.getByRole('button',{name:'Enviar petición'}).click();
    await expect(page.locator('.editor-output')).toContainText('"status": 200');
    await expect(page.locator('.editor-output')).toContainText('hello');
    expect(requests).toBe(1);
  } finally { server.closeAllConnections(); server.close(); }
});

test('workflows and in-memory result transfer run through normal UI', async ({page}) => {
  await page.goto('./#/workflows');
  await page.getByLabel('Entrada inicial').fill('hola');
  await page.getByLabel('Añadir herramienta').selectOption('base64');
  await page.getByRole('button',{name:'Añadir paso'}).click();
  await page.getByLabel('Añadir herramienta').selectOption('base64');
  await page.getByRole('button',{name:'Añadir paso'}).click();
  await page.getByLabel('Operación').nth(1).selectOption('decode');
  await page.getByRole('button',{name:'Ejecutar workflow'}).click();
  await expect(page.locator('.workflow-output').last()).toHaveText('hola');
  const definitionDownload=page.waitForEvent('download');
  await page.getByRole('button',{name:'Exportar definición'}).click();
  const definition=await readFile(await (await definitionDownload).path());
  await page.locator('input[type=file]').setInputFiles({name:'workflow.json',mimeType:'application/json',buffer:definition});
  await expect(page.locator('.workflow-step')).toHaveCount(2);
  await page.getByLabel('Entrada inicial').fill('mundo');
  await page.getByRole('button',{name:'Ejecutar workflow'}).click();
  await expect(page.locator('.workflow-output').last()).toHaveText('mundo');
  await page.goto('./#/tool/base64');
  await page.getByLabel('Entrada',{exact:true}).fill('hola');
  await page.getByRole('button',{name:'Procesar',exact:true}).click();
  await page.getByLabel('Enviar resultado a').selectOption('text-case');
  await page.getByRole('button',{name:'Enviar',exact:true}).click();
  await expect(page.getByLabel('Entrada',{exact:true})).toHaveValue('aG9sYQ==');
});

test('advanced editor synchronizes input and static tool pages are discoverable', async ({page}) => {
  await page.goto('./tools/json-format/');
  await expect(page.getByRole('heading',{name:'Formateador JSON'})).toBeVisible();
  await page.getByRole('link',{name:'Abrir Formateador JSON'}).click();
  await page.getByRole('button',{name:'Avanzado'}).click();
  const editor=page.locator('.cm-content');
  await expect(editor).toBeVisible();
  await editor.fill('{"a":1}');
  expect((await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze()).violations).toEqual([]);
  await page.getByRole('button',{name:'Procesar JSON'}).click();
  await expect(page.locator('.editor-output')).toContainText('"a": 1');
  await page.getByRole('button',{name:'Básico'}).click();
  await expect(page.getByLabel('Entrada',{exact:true})).toHaveValue('{"a":1}');
});

test('installed app resources support offline local tools', async ({page,context}) => {
  test.setTimeout(90000);
  await page.goto('./');
  await page.waitForFunction(async()=>Boolean((await navigator.serviceWorker.getRegistration())?.active),{},{timeout:20000});
  await expect(page.locator('.local-status')).toHaveAttribute('data-offline','ready',{timeout:60000});
  await page.reload();
  await page.waitForFunction(()=>Boolean(navigator.serviceWorker.controller),{},{timeout:15000});
  await context.setOffline(true);
  try {
    await page.goto('./#/tool/base64?example=1');
    await expect(page.locator('.editor-output')).toBeVisible();
    await page.reload();
    await expect(page.locator('.editor-output')).toBeVisible();
    await page.goto('./#/tool/sqlite?example=1');
    await expect(page.locator('.editor-output')).toContainText('DevKit',{timeout:15000});
  } finally { await context.setOffline(false); }
});

test('every local example route produces its expected output', async ({page}) => {
  test.setTimeout(120000);
  for (const tool of tools.filter(item=>!['file-hash','qr-reader','rest'].includes(item.id))) {
    await page.goto('./#'+tool.route+'?example=1');
    await expect(page.getByRole('heading',{name:tool.name[0],exact:true})).toBeVisible();
    await expect(page.locator('.workbench-footer [role=status]')).toHaveText(/Resultado disponible|JSON válido/,{timeout:15000});
  }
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

test.describe('cold worker loading', () => {
  test.use({ serviceWorkers: 'block' });
  test('large files are rejected and Regex worker executes from Pages base path', async ({ page, context }) => {
    let delayed = false;
    await context.route('**/worker-*.js', async route => {
      delayed = true;
      await new Promise(resolve => setTimeout(resolve, 1800));
      await route.continue();
    });
    await page.goto('./#/tool/regex');
    await page.getByRole('button', { name: 'Cargar ejemplo' }).click();
    await page.getByRole('button', { name: 'Buscar coincidencias' }).click();
    await expect(page.locator('.editor-output')).toContainText('2026', { timeout: 15000 });
    expect(delayed).toBe(true);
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
