# DevKit by NXDLabs

**Everything a developer needs, right in the browser.**

DevKit reúne herramientas de desarrollo, datos, redes y criptografía en un espacio de trabajo bilingüe. Las herramientas procesan sus entradas en el navegador y el cliente REST envía peticiones al destino elegido. La distribución de producción es estática, instalable como PWA y funciona en GitHub Pages.

**Demo pública** · [DevKit en GitHub Pages](https://NXD-Labs.github.io/devkit/)

![Dashboard de DevKit](docs/img/dashboard.png)

![Formateador JSON en DevKit](docs/img/json-workbench.png)

## Herramientas del MVP

| Categoría | Herramientas |
| --- | --- |
| JSON y datos | Formateador y validador JSON, JSON Schema, conversiones CSV/TSV ↔ JSON, YAML y TOML a JSON |
| Codificación | Base64/Base64URL, componentes URL, generador y lector QR, bases numéricas y timestamps Unix/ISO |
| Seguridad | UUID v4/v7, contraseñas, hashes de texto y archivos, HMAC e inspección JWT |
| Redes y sistemas | IPv4 y CIDR, inspector de URL |
| Desarrollo | Regex, comparación de texto, Markdown, Cron y herramientas de texto |
| Diseño | Conversión HEX, RGB(A), HSL(A) y HSV(A) |
| Bases de datos | Formateador SQL y consola SQLite WASM |
| Cliente API | Explorador OpenAPI y cliente HTTP/REST |

El dashboard y las rutas se alimentan de un catálogo de 34 herramientas. Incluye búsqueda bilingüe, paleta Ctrl/Cmd + K, favoritos reordenables, historial opcional, modos de catálogo, editor avanzado CodeMirror, temas claro/oscuro/sistema y preferencias importables. Ctrl/Cmd + Intro ejecuta la herramienta abierta. Los resultados compatibles pueden enviarse a otras herramientas y los Workflows encadenan pasos locales.

La identidad combina índigo, cian y fondos azulados, con Inter, JetBrains Mono y Lucide. Consulta [DESIGN.md](DESIGN.md) y el [contrato de interacción](UX-CONTRACT.md).

## Desarrollo local

Usa Node 24.15 o superior dentro de la rama 24. Las versiones de Node y TypeScript compatibles con Angular 22 se detallan en [la referencia de Angular](https://angular.dev/reference/versions).

```sh
npm ci
npm start
```

Abre `http://localhost:4200/`. Para verificar el build de Pages localmente:

```sh
npm test
npm run build:pages
npx playwright install chromium
npm run test:e2e
npm run preview
```

El servidor de previsualización se abre en `http://127.0.0.1:4200/devkit/`. Playwright arranca su propio servidor si esa URL no está disponible.

## Arquitectura

- `src/app/core` contiene el registro tipado, la búsqueda, las preferencias y los metadatos del historial. Utiliza Signals, LocalStorage y Dexie.
- `src/app/layout` y `src/app/features` contienen componentes standalone, rutas diferidas, Angular CDK y el formulario reactivo compartido. Tailwind y los tokens CSS viven en `src/styles.css`.
- `src/app/tools` define contratos de solicitud y resultado, y carga módulos de dominio por demanda. Regex y diff se ejecutan en un Web Worker cancelable. Web Crypto calcula hashes SHA y genera valores aleatorios.
- `tests/unit` verifica algoritmos y vectores de referencia. `tests/e2e` comprueba rutas, privacidad, persistencia, accesibilidad automatizada y el build bajo la subruta de Pages.

Consulta [cómo añadir una herramienta](docs/ADDING_A_TOOL.md).

## GitHub Pages

En el repositorio, selecciona **Settings → Pages → Source → GitHub Actions**. El workflow de `.github/workflows/pages.yml` verifica pull requests y publica desde `main` si pasan las pruebas y la compilación. Usa el nombre del repositorio para el prefijo por defecto. Define la variable de repositorio `DEVKIT_BASE_PATH` con barras inicial y final para cambiarlo. Para servir con dominio personalizado desde la raíz, usa `/`.

Las rutas hash se conservan al recargar. La compilación genera páginas informativas indexables bajo `tools/`, un sitemap y el service worker para el uso sin conexión. Las fuentes, los iconos, los workers y SQLite WASM se resuelven bajo el prefijo del build. GitHub Pages entrega los archivos de `dist/devkit/browser`.

## Privacidad y límites

Las entradas e intermedios permanecen en memoria. Los favoritos y preferencias se guardan en LocalStorage. IndexedDB guarda el identificador, la hora de apertura y el número de accesos de cada herramienta cuando el historial está activo. La página **Privacidad** describe las operaciones de almacenamiento y conexión.

Los editores aceptan hasta 1 MiB por entrada. Regex, diff, JSON Schema y SQLite tienen límites de ejecución. La vista previa Markdown escapa HTML incrustado y mantiene las imágenes sin cargar. El inspector JWT decodifica el contenido sin verificar la firma. MD5 y SHA-1 se incluyen para comprobaciones heredadas. El cliente REST realiza peticiones expresas con CORS, sin cookies automáticas y sin seguir redirecciones. La PWA almacena recursos estáticos, no entradas ni respuestas de API.

[Auditoría y mejoras propuestas](docs/AUDITORIA.md) · [Roadmap](ROADMAP.md) · [Contribuir](CONTRIBUTING.md) · [Seguridad](SECURITY.md) · [Cambios](CHANGELOG.md) · [Licencia MIT](LICENSE)

Desarrollado por **NXDLabs**.
