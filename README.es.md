# blockAI Lite

[English](README.md) · [Bahasa Indonesia](README.id.md) · [한국어](README.ko.md) · [日本語](README.ja.md) · [简体中文](README.zh-CN.md) · **Español**

Una extensión de Chrome (Manifest V3) que bloquea anuncios y rastreadores, limita las ventanas emergentes y le avisa antes de abrir un enlace o sitio peligroso. Todas las comprobaciones se hacen en su propio ordenador, sin telemetría.

Versión actual: 0.16.2. El panel de inicio y la página de revisión están disponibles en 16 idiomas. La vista de detalles y la página de ajustes, por ahora, solo están en indonesio.

Versión para Android: [blockAI for Android](https://github.com/Artaniel901/blockAI-android).

## Capturas de pantalla

| Panel de inicio | Revisión de un enlace |
|---|---|
| <img src="docs/screenshots/popup-home.png" width="300" alt="Panel de inicio de blockAI con los botones YouTube, Navegar por internet y Revisar un archivo o enlace"> | <img src="docs/screenshots/check-link.png" width="480" alt="Página de revisión de enlaces que muestra un resultado peligroso para evil.example"> |

| Aviso antes de una página de riesgo | Página detenida |
|---|---|
| <img src="docs/screenshots/link-guard-warning.png" width="420" alt="Aviso de Link Guard sobre una página que imita el inicio de sesión de un banco"> | <img src="docs/screenshots/blocked-page.png" width="420" alt="Página detenida porque la dirección está en la lista de amenazas"> |

Ajustes, resumen de protección:

<img src="docs/screenshots/settings.png" width="860" alt="Página de ajustes con el resumen de protección y los eventos recientes">

Las capturas provienen de un perfil de prueba de Chrome en un servidor de pruebas local. Los nombres de sitios que aparecen en ellas (evil.example, bca-login-verify.example) son inventados.

## Funciones

### Anuncios, rastreadores y elementos de página
- Bloquea las solicitudes de anuncios y rastreadores con las reglas de red de Chrome (declarativeNetRequest). Las listas se construyen a partir de EasyList, EasyPrivacy, ABPindo (Indonesia), List-KR y YousList (Corea).
- Oculta elementos publicitarios, con reglas específicas para 2.619 sitios. Los avisos de cookies también se pueden ocultar si usted lo activa.
- Selector de elementos: haga clic en la parte de una página que quiera ocultar y la regla se guarda para ese sitio.
- Maneja los scripts de detección de bloqueadores de anuncios en sitios normales y ayuda en las páginas de enlaces acortados sin acelerar su cuenta regresiva.

### Ventanas emergentes
- Dos modos, Equilibrado y Estricto. El modo Equilibrado sigue permitiendo las ventanas que usted abre con un clic. El modo Estricto limita todas las ventanas nuevas, incluidas las de inicio de sesión.

### Enlaces y sitios peligrosos
- Link Guard busca patrones de dirección sospechosos: dominios que imitan marcas indonesias y coreanas (BCA, BRI, DANA, Tokopedia, Naver, Toss y otras), letras cirílicas o griegas que se parecen a las latinas, y archivos de programas de servidores gratuitos de carga.
- Un modelo de ML local (regresión logística entrenada con el conjunto de datos PhiUSIIL) puntúa el nombre del dominio. Aprende de sus propias decisiones, como "Situs ini aman" (este sitio es seguro) o "Laporkan phishing" (denunciar phishing).
- Las listas públicas de dominios de phishing y malware se actualizan automáticamente cada 12 horas. Las páginas que están en esas listas se detienen antes de abrirse.

### Inicio y revisiones
- El panel de inicio tiene tres botones grandes: YouTube, Navegar por internet y Revisar un archivo o enlace.
- Revisar un archivo o enlace: pegue un enlace y el resultado aparece como Seguro, Conviene mirarlo con más cuidado o Peligroso, con el motivo. El enlace no se abre ni se envía a ningún sitio.
- Cada descarga se revisa por nombre de archivo, tipo de archivo, el veredicto del propio Chrome y el sitio de origen. blockAI nunca abre ni ejecuta un archivo descargado.

### Ajustes por sitio
- Perfiles de sitio: Anuncios, Rastreadores, Elementos, Ventanas emergentes, Avisos de cookies, Link Guard y ML se pueden configurar por separado para cada sitio y sus subdominios.
- Pause un sitio o pause todos los sitios.
- Los bancos, las billeteras electrónicas, las pasarelas de pago y los sitios del gobierno nunca se filtran con las listas de anuncios, para que sigan funcionando.

### Sus datos
- Historial local diario y de 7 días: elementos ocultados, ventanas emergentes evitadas, avisos y páginas detenidas. Solo se registran nombres de dominio. El historial se conserva 30 días, se puede desactivar el registro y se puede borrar el historial.
- Copia de seguridad y restauración completas en Ajustes, en Data & cadangan (datos y copia de seguridad). Una restauración se puede deshacer.

### blockAI Companion (opcional)
Si la aplicación de Windows blockAI Companion está instalada, el panel de inicio muestra una puntuación de seguridad del ordenador y el resultado de sus revisiones de programas. Companion también puede revisar las descargas terminadas. Se comunican mediante Native Messaging, solo dentro de ese ordenador. Companion no está en este repositorio y la extensión funciona por completo sin él.

## YouTube

YouTube vigila sus propios anuncios. Cuando se bloquean sus anuncios o su medición de anuncios, se quitan de los datos del video, se ocultan o se saltan automáticamente, una cuenta gratuita de YouTube puede recibir un aviso de que no se permiten los bloqueadores de anuncios, y el video puede detenerse.

Por eso blockAI no filtra anuncios ni rastreadores en YouTube de forma predeterminada (youtube.com, youtube-nocookie.com, youtubekids.com, videos de YouTube incrustados en otros sitios y marcos dentro de YouTube). Los ajustes globales y los modos automáticos no cambian esto. La revisión de enlaces, el bloqueo de sitios peligrosos, el control de ventanas emergentes, los avisos de cookies y sus propias reglas de elementos siguen funcionando en YouTube.

Para bloquear los anuncios de YouTube, abra youtube.com, haga clic en el icono de blockAI, abra Atur situs ini (configurar este sitio), active Iklan (anuncios) y Tracker (rastreadores) si lo desea, pulse Simpan (guardar) y vuelva a cargar la página. Después, YouTube puede mostrar su aviso sobre bloqueadores de anuncios. blockAI nunca oculta ese aviso, para que siempre vea lo que realmente ocurre. Para volver a la configuración predeterminada, desactive de nuevo ambos interruptores y guarde.

## Privacidad

- Sin telemetría y sin cuenta. Los ajustes, el historial y los datos de aprendizaje del ML se guardan en el almacenamiento de Chrome en su ordenador.
- La extensión descarga solo dos listas de amenazas de `malware-filter.gitlab.io`, cada 12 horas. Su historial de navegación no se envía. Puede desactivar esta descarga en Ajustes con "Daftar ancaman otomatis" (listas de amenazas automáticas).
- La extensión no lee ni modifica las conexiones HTTPS y no instala certificados.

## Instalación

blockAI Lite todavía no está en la Chrome Web Store. Para instalarla:

1. Descargue este repositorio (el botón Code y luego Download ZIP) y extráigalo. Deje la carpeta en un lugar donde no se borre.
2. Abra `chrome://extensions` en Chrome.
3. Active el Modo de desarrollador en la esquina superior derecha.
4. Haga clic en Cargar descomprimida y elija la carpeta que contiene `manifest.json`.
5. Fije el icono de blockAI desde el icono de pieza de rompecabezas de la barra de herramientas.

Chrome ejecuta la extensión directamente desde esa carpeta, así que no la mueva ni le cambie el nombre. El ID de la extensión se calcula a partir de la ruta de la carpeta: una carpeta nueva significa una extensión nueva, y sus ajustes anteriores y sus datos de aprendizaje del ML no se trasladan con ella.

Para actualizar, reemplace el contenido de la carpeta con la versión nueva y luego haga clic en el botón de recarga de blockAI Lite en `chrome://extensions`. Los cambios de cada versión están en [INSTALL.md](INSTALL.md) (en indonesio).

La versión mínima de Chrome es la 121. Otros navegadores basados en Chromium no se han probado.

## Permisos

| Permiso | Para qué se usa |
|---|---|
| `storage` | Ajustes, perfiles de sitio, historial local y datos de aprendizaje del ML |
| `alarms` | Actualizar las listas de amenazas cada 12 horas |
| `declarativeNetRequest` | Bloquear solicitudes de anuncios, rastreadores y sitios peligrosos |
| `activeTab`, `tabs` | Saber qué sitio está abierto en la pestaña actual, para el panel y los perfiles de sitio |
| `nativeMessaging` | Comunicarse con blockAI Companion, si está instalado |
| `downloads` | Leer la lista de descargas para revisar archivos de riesgo |
| `scripting` | Agregar el script de YouTube solo en los dominios de YouTube donde usted activó Anuncios |
| `http://*/*`, `https://*/*` | Ejecutar los filtros y Link Guard en todos los sitios |

## Estructura de carpetas

| Ruta | Contenido |
|---|---|
| `manifest.json` | Declaración de la extensión y número de versión |
| `background.js` | Service worker: ajustes, reglas de red, listas de amenazas, descargas |
| `core.js` | Lógica de políticas compartida: perfiles de sitio, reglas de YouTube, reglas dinámicas |
| `content.js`, `anti-adblock.js`, `popup-guard.js`, `site-ads.js`, `player-ads.js` | Scripts que se ejecutan en las páginas |
| `youtube-network.js` | Quita los datos de anuncios de YouTube; se agrega solo cuando usted lo activa |
| `phishing-ml.js`, `phishing-ml-page.js` | Modelo de ML local |
| `pages/` | Panel, ajustes, página de bloqueo y página de revisión |
| `rules/`, `data/` | Listas de filtros convertidas, datos iniciales, traducciones |
| `ml/` | Conjunto de datos y scripts de entrenamiento del modelo |
| `docs/screenshots/` | Las imágenes de este README |
| `tools/` | Herramientas de compilación y comprobación |
| `tests/` | Pruebas automatizadas |

## Desarrollo

No hay dependencias de npm. Solo necesita Node.js 22 o posterior (probado con Node.js 24).

Ejecute todas las pruebas desde la carpeta del repositorio:

```bash
node --test "tests/*.test.js"
```

Reconstruya las listas de filtros. Esto descarga las listas más recientes en una carpeta de caché que usted elija:

```bash
node tools/build-filters.cjs <cache-folder> --download
```

Otras herramientas:
- `node tools/contrast.cjs` comprueba el contraste de los colores del texto de la interfaz.
- `node tools/ui-shots.cjs <extension-folder> <output-folder>` genera las páginas de la extensión en un Chrome de prueba sin interfaz y guarda capturas de pantalla. Todos los nombres de host se resuelven a un servidor de pruebas local.
- `tools/build-i18n.cjs` construye `data/i18n.js` a partir de `tools/i18n-own.cjs` y del texto de la aplicación blockAI para Android. Necesita la carpeta `res` de ese proyecto de Android.
- `ml/` contiene el generador del conjunto de datos y el entrenamiento del modelo. Consulte [ml/README.md](ml/README.md).

## Limitaciones

- Las listas de anuncios incluidas cambian solo cuando se reconstruye la extensión. Las listas de amenazas se actualizan solas, las de anuncios no.
- La extensión funciona solo en Chrome. Los anuncios dentro de otras aplicaciones quedan fuera de su alcance.
- "Seguro" significa que las revisiones no encontraron nada. No es una garantía de que un sitio o archivo sea seguro.
- Las pruebas automatizadas usan páginas de prueba y API simuladas. El comportamiento de YouTube con una cuenta gratuita con sesión iniciada no se ha probado en vivo.

## Licencia

El código de blockAI está bajo la licencia MIT, consulte [LICENSE](LICENSE).

Los datos de filtros incluidos (`rules/ads.json`, `rules/trackers.json`, `data/filters.js`) se convierten de listas de terceros y conservan sus licencias originales: EasyList, EasyPrivacy y ABPindo (GPL-3.0 o CC BY-SA 3.0), List-KR (GPL-3.0) y YousList (CC BY 4.0). El modelo de ML se entrena con el conjunto de datos PhiUSIIL (Prasad y Chandra, 2024, CC BY 4.0). Los detalles están en [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
