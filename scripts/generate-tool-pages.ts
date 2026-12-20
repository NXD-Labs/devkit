import { mkdir, writeFile } from 'node:fs/promises';
import { tools, categoryById } from '../src/app/core/catalog';

const root = 'https://nxd-labs.github.io/devkit/';
const escape = (value: string) => value.replace(/[&<>"']/g, character => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[character]!);
const urls = [root];
for (const tool of tools) {
  const path = `tools/${tool.id}/`;
  const canonical = root + path;
  const title = `${tool.name[0]} | DevKit`;
  const description = tool.description[0];
  const category = categoryById(tool.category)!.label[0];
  await mkdir('public/' + path, { recursive:true });
  await writeFile('public/' + path + 'index.html', `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escape(title)}</title><meta name="description" content="${escape(description)}"><link rel="canonical" href="${canonical}">
<meta property="og:title" content="${escape(title)}"><meta property="og:description" content="${escape(description)}"><link rel="icon" href="../../devkit.svg">
<style>body{margin:0;background:#0b1120;color:#f8fafc;font:1rem/1.6 system-ui,sans-serif}main{max-width:680px;margin:auto;padding:64px 24px}a{color:#c4c6ff}h1{font-size:clamp(2rem,6vw,3rem);line-height:1.15}.open{display:inline-block;padding:12px 20px;background:#574ee0;color:white;border-radius:8px;text-decoration:none;font-weight:650}small{color:#a7b4ca}a:focus-visible{outline:2px solid #a5b4fc;outline-offset:4px}</style></head>
<body><main><a href="../../">DevKit</a> <small> / ${escape(category)}</small><h1>${escape(tool.name[0])}</h1><p>${escape(description)}</p><p>${tool.id === 'rest' ? 'El cliente transmite los datos al destino que elijas al ejecutar la petición.' : 'La herramienta procesa tus datos en el navegador.'}</p><p><a class="open" href="../../#${tool.route}">Abrir ${escape(tool.name[0])}</a></p><p><a href="../../">Ver todas las herramientas</a></p></main></body></html>`, 'utf8');
  urls.push(canonical);
}
await writeFile('public/sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + urls.map(url => `  <url><loc>${url}</loc></url>`).join('\n') + '\n</urlset>\n');
