# Roadmap

1. **MVP.** Registro y contratos tipados, dashboard y búsqueda bilingüe, favoritos y preferencias, editores compartidos y 19 utilidades. Pruebas deterministas, Playwright y GitHub Pages.
2. **Developer Pro.** Monaco, PWA y estrategia de caché de recursos, cliente REST con CORS, generadores de configuración y criptografía avanzada.
3. **Data Tools.** SQL por dialectos, SQLite WASM en un worker, conversiones, exploración y gráficos de datos.
4. **Workflows.** Puerto de ejecución sobre contratos de tipo, edición de pasos, cancelación, resultados en memoria y configuración importable.
5. **Consolidación.** Catálogo restante, auditorías de privacidad y accesibilidad, rendimiento y versión 1.0.

## Decisiones técnicas

El registro identifica rutas y disponibilidad. Los módulos de dominio implementan un contrato de transformación reutilizable e independiente de Angular. Los trabajadores aíslan regex y diff y tienen plazos de ejecución. Dexie conserva solo metadatos de navegación. Los módulos se cargan dinámicamente. El servidor de desarrollo y Node se usan al construir y probar, y el despliegue contiene recursos estáticos.

GitHub Pages exige una compilación bajo la ruta del repositorio y HTTPS para Web Crypto. Las expresiones regulares y comparaciones grandes tienen límites de tiempo. La inspección JWT muestra contenido sin autenticarlo. Los planes de cacheado, CORS, WASM y cancelación de consultas se verificarán en sus fases.
