# Auditoría de DevKit

## Resumen

DevKit es un banco de trabajo gratuito para desarrolladores. Su objetivo principal es permitir encontrar, ejecutar y reutilizar utilidades con poca fricción y procesamiento local. La auditoría evalúa el producto como aplicación técnica y catálogo de herramientas.

La revisión inicial obtuvo **81/100** en una valoración orientativa de cinco áreas. Se probaron las 15 herramientas originales, las seis categorías activas, inicio, favoritos, recientes, configuración, privacidad, Workflows y una categoría inexistente. Se revisó el código de la aplicación y se ejecutaron pruebas en el navegador sobre el build de Pages del mismo commit publicado.

La actualización incorpora cuatro herramientas con procesamiento local y mejoras de navegación, diseño adaptable, metadatos y descargas. El catálogo pasa a **19 herramientas**.

## Evaluación inicial

La puntuación parte de 100 por área y resta 25 por un bloqueo de alto impacto, 10 por una deficiencia media y 5 por un detalle de presentación. La valoración no equivale a una certificación ni a una puntuación de Lighthouse.

| Área | Puntuación | Hallazgo principal |
| --- | ---: | --- |
| SEO y compartición | 80/100 | Título de 17 caracteres sin referencia a las herramientas de desarrollo. Todas las rutas repetían el título de inicio. |
| Contenido y claridad | 90/100 | Workflows aparecía en navegación y en el dashboard aunque su ejecución todavía está prevista. |
| Uso y descubrimiento | 80/100 | Los accesos frecuentes quedaban después del catálogo y no había una acción para recuperar resultados al combinar filtros sin coincidencias. |
| Accesibilidad | 80/100 | La paleta no exponía la selección activa al lector de pantalla y el menú móvil no gestionaba el foco ni aislaba el fondo. |
| Técnica y móvil | 75/100 | A 320 px se cortaban palabras del encabezado. En Markdown a 768 px la barra de acciones invadía el panel. Faltaban metadatos Open Graph. |

| Dimensión de producto | Valoración inicial (1–5) | Observación |
| --- | ---: | --- |
| Claridad | 4 | La cabecera comunica el propósito y el procesamiento local. Workflows necesitaba indicar su estado. |
| Uso | 4 | La búsqueda bilingüe y los favoritos funcionan. El acceso a las herramientas frecuentes podía ser más directo. |
| Confianza | 4 | La política de privacidad explica el almacenamiento local. El enlace a GitHub todavía apuntaba al propietario anterior. |
| SEO | 4 | La descripción tenía 78 caracteres y el título solo 17. |
| Accesibilidad | 4 | Axe no detectó infracciones en las páginas revisadas. Había mejoras manuales de teclado y foco. |
| Móvil y velocidad | 4 | La interfaz respondía hasta 320 px, pero la jerarquía móvil y una barra de tablet requerían ajustes. |
| Contenido | 4 | Las descripciones de las herramientas son útiles y concretas. Había información repetida en inicio. |

## Mejoras aplicadas

| Prioridad | Mejora | Resultado |
| --- | --- | --- |
| Alta | Navegación accesible | Paleta de comandos con combobox, selección anunciada y navegación por flechas. Menú móvil con aislamiento del contenido, foco inicial, cierre con Escape y restauración del foco. El cambio de página lleva el foco al contenido. |
| Alta | Interfaz a 320 px | Cabecera del editor con espacio completo para el título, favoritos en su propia fila, catálogo en una columna y acceso al ejemplo JSON desde una cabecera compacta. |
| Media | Descubrimiento de herramientas | Favoritos y recientes disponibles antes del catálogo cuando hay datos. Botón para limpiar filtros. Las categorías inexistentes muestran una explicación y acceso al catálogo. |
| Media | Metadatos y navegación | Títulos ES/EN por ruta, título de inicio de 35 caracteres, descripción de 150 caracteres, Open Graph y URL canónica del proyecto. Enlace actualizado a GitHub. |
| Media | Calidad del editor | Los controles de salida pueden ocupar varias filas en anchos estrechos. Descargas con tipos MIME correspondientes al archivo. El selector de color refleja el resultado convertido. |

La identidad gráfica, el ejemplo de terminal en escritorio, el tema claro y oscuro y la arquitectura de paneles compartidos se conservan. Se retiraron los bloques redundantes de recomendaciones y de Workflows en inicio para centrar la navegación en las herramientas disponibles.

## Herramientas incorporadas

| Herramienta | Uso y alcance |
| --- | --- |
| CSV a JSON | Convierte CSV o TSV con cabeceras, separadores configurables, campos multilineales y comillas escapadas. Conserva los valores como texto, incluidos ceros iniciales. |
| JSON a CSV | Exporta listas de objetos y combina sus columnas. Conserva la representación de números grandes y de valores anidados. Permite descargar CSV o TSV y anteponer un apóstrofo a texto susceptible de interpretarse como fórmula. |
| Inspector de URL | Desglosa protocolo, dominio, puerto, ruta, parámetros repetidos y fragmento sin conectarse al destino. |
| Conversor de bases numéricas | Convierte enteros con signo entre binario, octal, decimal y hexadecimal mediante precisión entera arbitraria. |

Las conversiones tabulares validan las cabeceras, las comillas y el número de campos por registro. Se limita la salida para evitar tablas que crezcan desproporcionadamente. El modo opcional de apóstrofo de CSV reduce el riesgo de fórmulas al importar texto en hojas de cálculo, pero su comportamiento depende del programa y no constituye una protección universal. [OWASP, CSV Injection](https://owasp.org/www-community/attacks/CSV_Injection).

## Verificación

| Indicador | Antes | Después |
| --- | ---: | ---: |
| Herramientas catalogadas | 15 | 19 |
| Escenarios de ruta, viewport e idioma revisados | 72 | 116 |
| Infracciones automáticas de axe en escenarios revisados | 0 | 0 |
| Errores JavaScript durante la revisión | 0 | 0 |
| Peticiones a orígenes externos durante la ejecución de ejemplos | 0 | 0 |
| Desbordamientos visibles de paneles detectados | 1 | 0 |
| Títulos diferenciados por página | No | Sí |
| Tamaño inicial de producción estimado comprimido | 126,71 kB | 128,02 kB |

Se revisaron las resoluciones 1440 × 900 y 768 × 900 con tema oscuro, y 320 × 800 con tema claro en español. La revisión final añadió una pasada a 390 × 844 en inglés con tema oscuro. Las 19 herramientas ejecutaron sus ejemplos en las cuatro configuraciones, para un total de 76 ejecuciones correctas. También se verificó la paleta con resultados y sin ellos, y el menú móvil. La compilación de producción y las 24 pruebas automáticas (14 unitarias y 10 de navegador) pasaron. No se añadieron dependencias para las cuatro herramientas nuevas.

Las pruebas de axe cubren reglas automatizables. Quedan fuera de esta medición la experiencia con lectores de pantalla reales, la navegación táctil en dispositivos físicos, las métricas de rendimiento de usuarios reales y una evaluación de seguridad especializada. La arquitectura de rutas hash tampoco permite inferir una indexación independiente de cada herramienta a partir de los nuevos títulos.

## Propuestas de herramientas adicionales

| Prioridad | Herramienta | Implementación posible | Esfuerzo |
| --- | --- | --- | --- |
| P1 | Validador JSON Schema | Editor de esquema y otro de datos, informes con rutas de validación y referencias locales. | Medio |
| P1 | Conversor YAML y TOML | Transformación a JSON, validación de sintaxis y límites para estructuras complejas. | Medio |
| P1 | Decodificador y generador cron | Interpretación de expresiones, próximos disparos y selección explícita de zona horaria. | Medio |
| P1 | Utilidades de texto | Conversión entre camelCase, snake_case y kebab-case, recuento de caracteres, bytes y líneas, eliminación de duplicados. | Bajo |
| P1 | Verificador de hashes de archivos | Comparar el hash esperado con un archivo leído localmente, sin forzar su conversión a texto. | Medio |
| P2 | Generador HMAC | Entrada y clave independientes, algoritmo seleccionable y resultado en HEX o Base64. | Medio |
| P2 | Formateador SQL | Selección de dialecto, formateo y minificado, sin ejecutar consultas. | Medio |
| P2 | Explorador OpenAPI | Importar la especificación, buscar endpoints y generar ejemplos de peticiones. | Medio |
| P2 | Generador y lector QR avanzado | Tamaño PNG configurable, corrección de errores, modos de texto, Wi-Fi y contacto, lectura de imagen local. | Medio |
| P3 | SQLite local | Motor WASM en worker, importación de datos, consultas cancelables y exportación. | Alto |
| P3 | Cliente HTTP/REST | Métodos, cabeceras, cuerpo, vistas de respuestas y cancelación. Las peticiones se enviarían únicamente a un destino elegido expresamente. | Alto |

## Propuestas de evolución del producto

| Orden | Mejora | Motivo e implementación |
| ---: | --- | --- |
| 1 | Editor avanzado | Evaluar resaltado para formatos, numeración de líneas, plegado y búsqueda dentro del texto. Cargar el editor de código bajo demanda para contener el tamaño inicial. |
| 2 | Acciones entre herramientas | Enviar una salida de texto compatible como entrada de otra herramienta. Debe conservarse en memoria, con confirmación si se va a reemplazar una entrada ya escrita. Es el primer paso hacia Workflows. |
| 3 | Preferencias de trabajo | Añadir vistas de catálogo compacta y por categorías, historial de comandos sin datos de entrada y persistencia de ajustes del editor. |
| 4 | PWA | Permitir instalar DevKit y usarlo sin conexión después de cargar sus recursos. Definir actualizaciones de versionado y caché de assets. |
| 5 | Workflows | Crear una ejecución de pasos con contratos de formato, progreso, cancelación, importación y exportación de definiciones. |
| 6 | Cobertura y SEO | Añadir pruebas parametrizadas de herramientas, dispositivos físicos, lectores de pantalla e informes de rendimiento. A medio plazo, valorar páginas indexables por herramienta compatibles con GitHub Pages. |

Para priorizar valor con bajo coste, las próximas incorporaciones serían el validador JSON Schema, las utilidades de texto y la acción para enviar resultados a otra herramienta. Una alternativa de texto para probar en la cabecera de inicio es «Tus herramientas de desarrollo, en un solo lugar», acompañada de «Formatea JSON, convierte datos y depura código desde tu navegador». La llamada a la acción «Explorar herramientas» ya orienta correctamente al usuario.

## Segunda fase de implementación

El catálogo se amplió a 34 herramientas. Se incorporaron JSON Schema (draft 7 y 2020-12), YAML y TOML a JSON, analizador y generador cron, conversión, estadísticas y deduplicación de texto, verificación de archivos, HMAC, SQL, exploración OpenAPI, lector QR, SQLite y cliente REST. El generador QR admite modos de texto, Wi-Fi y contacto, corrección de errores y tamaños PNG de 256 a 2048 píxeles.

Se incorporaron preferencias de catálogo y panel, historial de comandos por identificador, CodeMirror bajo demanda, transferencias de texto entre herramientas y Workflows de hasta diez pasos. Las definiciones se pueden importar y exportar. La ejecución y sus resultados permanecen en memoria con cancelación en los pasos que utilizan trabajadores o servicios abortables.

La aplicación de producción incluye el service worker de Angular con caché de recursos estáticos y páginas descriptivas ES por herramienta con sitemap. Son vías de acceso a la aplicación a través de sus rutas hash. No se presupone que los buscadores ya las hayan indexado. [Configuración del service worker de Angular](https://angular.dev/ecosystem/service-workers/config).

REST es la única herramienta que efectúa una petición al destino indicado. La solicitud requiere la acción de enviar. Usa CORS, omite credenciales automáticas y bloquea redirecciones. [MDN, Fetch API](https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API/Using_Fetch).

JSON Schema usa instancias distintas de Ajv para draft 7 y 2020-12. Las referencias externas no se descargan y `format` se trata como anotación. [Ajv, versiones de JSON Schema](https://ajv.js.org/json-schema.html).

La revisión de la segunda fase cubrió 183 escenarios de ruta, viewport e idioma. Los ejemplos de las 31 herramientas locales que admiten ejecución automática funcionaron en cuatro configuraciones. Las otras tres herramientas se comprobaron con archivos reales de prueba o un endpoint HTTP local. No se detectaron infracciones automatizadas de axe, errores JavaScript, desbordamientos ni peticiones externas durante la auditoría de rutas. El editor avanzado se revisó en ambos temas y el arranque sin conexión verificó incluso SQLite WASM. Pasaron 16 pruebas unitarias y 16 pruebas de navegador. La compilación de producción quedó en 495,47 kB de recursos iniciales (132,01 kB de transferencia estimada comprimida).

La comprobación pública confirmó el uso sin conexión después de precargar los 112 recursos estáticos. Se añadió un indicador visible de preparación que espera a que estén disponibles en la caché. Con este ajuste, la compilación inicial es de 496,90 kB (132,48 kB de transferencia estimada comprimida).

El trabajador de Regex y Diff tiene un plazo separado de arranque y conserva el límite de 1,5 segundos de ejecución una vez cargado.
