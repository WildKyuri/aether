# Aether

Panel personal de escritorio para el vault de Obsidian. Electron + React + Tailwind, pensado para Arch + Hyprland.

La app lee el vault como única fuente de datos: carrusel de carpetas numeradas, tablero de tareas, explorador de carpetas, bandeja, buscador y lector de notas. Escribe `Tareas.md` (marcar, añadir y editar tareas) y `_assets/aether/state/tareas.json` (hora de cada tarea completada, para borrarla a las 24 h). Las notas se crean, mueven y editan en Obsidian o en la terminal.

El lector renderiza Markdown, callouts, columnas, fórmulas con KaTeX, TikZ con TikZJax y PlantUML con el jar local (o el servidor configurado). Las notas con `cssclasses: cornell-note` se leen en formato Cornell: título centrado, pistas en la columna izquierda y notas a la derecha con línea divisoria, igual que el plugin Cornell Notes Pro del vault. TikZ va embebido en `public/tikzjax.js`; PlantUML necesita `~/.local/bin/plantuml.jar`, `java` y `dot`. La configuración se toma del plugin `obsidian-plantuml` del vault y se puede pisar desde `~/.config/aether.json`.

## Instalar

Requisitos: Linux, Node 22 (o `^20.19`; el `.nvmrc` pide 22) y npm. Opcional para diagramas: `java`, `dot` (Graphviz) y el jar de PlantUML del vault.

```bash
cd aether
npm ci               # instala exactamente lo del package-lock
npm start            # compila a dist/ y abre Electron
```

Al primer arranque, si la ruta del vault no existe, Aether muestra el selector de carpeta: elige la raíz del vault (la que contiene `.obsidian`). La ruta se guarda en `~/.config/aether.json` y Aether se reinicia solo. En los siguientes arranques ya no pregunta. La carpeta del vault también se puede cambiar desde el engranaje de la cabecera.

```bash
npm run dev          # Vite con recarga; F12 abre DevTools
npm run build        # solo compila a dist/
```

El proyecto no incluye el vault. Por defecto busca `~/all-in/obsidian`; se cambia con `AETHER_VAULT` (temporal) o con el campo `vault` de `~/.config/aether.json`.

## AppImage

```bash
npm run pack         # release/Aether-0.1.0-x86_64.AppImage
npm run pack:dir     # solo release/linux-unpacked/ (prueba rápida)
```

El AppImage es autocontenido: no necesita Node ni `node_modules` en la máquina destino. Se copia, se le da permiso de ejecución y se abre.

```bash
chmod +x Aether-0.1.0-x86_64.AppImage
./Aether-0.1.0-x86_64.AppImage
```

Si el sistema no tiene FUSE: `./Aether-0.1.0-x86_64.AppImage --appimage-extract-and-run`. El primer arranque pide el vault igual que `npm start`. `release/` y `node_modules/` están en `.gitignore`; no se comparten por git.

### Icono y lanzador

El icono del AppImage sale de `build/icon.png` (512×512); los originales están en `aether-icons/`. La cabecera usa `public/aether-icon.png` (48×48 en pantalla) en lugar del texto «Aether».

El AppImage no crea su entrada de menú. En este equipo está instalada a mano:

```text
~/.local/share/applications/aether.desktop
~/.local/share/icons/hicolor/512x512/apps/aether.png
```

`Exec` apunta con ruta absoluta al AppImage de `release/` e `Icon=aether`; si se mueve el AppImage, hay que editar `Exec`. `StartupWMClass=aether` coincide con el que declara `electron-builder.yml`.

### Regenerarlo

El AppImage es una foto fija del `dist/` y del `electron/` del momento en que se generó. **No se actualiza solo**: si cambias código y abres el AppImage viejo, ves el código viejo.

| Cambiaste | Para probar | Para el AppImage |
| --- | --- | --- |
| `src/` | `npm run dev` o `npm start` | `npm run pack` |
| `electron/*.cjs` | `npm start` | `npm run pack` |
| dependencias de `package.json` | `npm ci` y `npm start` | `npm ci && npm run pack` |

`npm run pack` ya compila con Vite antes de empaquetar; no hay que hacer `npm run build` a mano. Tarda cerca de un minuto y reutiliza el zip de Electron de la caché.

El nombre sale de `version` en `package.json`, así que dos builds seguidos sobrescriben el mismo archivo. Para conservar el anterior:

```bash
npm version patch --no-git-tag-version   # 0.1.0 → 0.1.1
npm run pack                             # Aether-0.1.1-x86_64.AppImage
```

Tus datos quedan fuera del paquete: `~/.config/aether.json` y el vault siguen igual al abrir la versión nueva. Cierra la ventana antes de abrir el AppImage recién generado; la instancia abierta sigue con el código con el que se lanzó.

Para el desarrollo diario no hace falta el AppImage: `npm start` compila y abre el código actual, y `npm run dev` recarga con Vite.

## Configuración

El engranaje de la cabecera, o `Ctrl+,`, abre el modal de configuración, con dos bloques: carpeta del vault y **Atajos de teclado**. Los cinco atajos editables (búsqueda, búsqueda con tecla suelta, tarjeta anterior/siguiente, abrir tarjeta) se reasignan con clic y pulsación, con validación de duplicados y teclas reservadas; los fijos aparecen con candado. Se guarda al instante en la clave `shortcuts` de `~/.config/aether.json`, sin tocar el resto del archivo ni el vault. **Restablecer** vuelve a los valores por defecto.

El registro está en `src/lib/shortcuts.js` y el modal en `src/components/Settings.jsx`; las opciones futuras se añaden ahí. No hay menú de aplicación, así que la app no trae `Ctrl+Q`, `Ctrl+W`, `Ctrl+R` ni zoom por teclado.

### Migración desde HQ

El proyecto se llamaba HQ y la carpeta `obsidian-ui`. El código actual solo lee el nombre nuevo: no hay respaldo para `hq.json` ni para `HQ_*`. Para migrar un equipo que venía de HQ:

1. `cp -n ~/.config/hq.json ~/.config/aether.json`
2. `mv "_assets/hq" "_assets/aether"` en la raíz del vault.
3. Cambiar `HQ_*` por `AETHER_*` en los lanzamientos manuales.
4. Apuntar la entrada del launcher al AppImage nuevo.

Queda una compatibilidad de lectura: si un vault todavía tiene `_assets/hq`, se leen de ahí las portadas y el reloj de tareas (`LEGACY_ASSETS_DIR` en `electron/vault.cjs`), pero las escrituras van siempre a `_assets/aether`.

## Wayland, NVIDIA y Vulkan

La app arranca con `ozone-platform-hint=auto` y detecta la sesión. En Wayland añade sola `--use-webgpu-adapter=opengles`, que evita el aviso de Chromium `'--ozone-platform=wayland' is not compatible with Vulkan`. Ese aviso viene de la ruta de WebGPU, no del compositor, y no cambia el render: la interfaz sigue en OpenGL y Wayland nativo. No hace falta configurar nada, ni en la laptop con iGPU ni en el equipo con RTX.

Ajustes solo para casos raros, en `~/.config/aether.json`:

| Clave | Efecto |
| --- | --- |
| `"webgpu": "vulkan"` | Devuelve el comportamiento por defecto de Chromium y el aviso |
| `"ozone": "x11"` | Fuerza XWayland |
| `"vulkan": false` | Desactiva Vulkan del compositor; no quita el aviso |

Equivalentes temporales: `AETHER_WEBGPU=vulkan npm start`, `AETHER_OZONE=x11 npm start`.

## Atajos

- `←` `→` cambian de tarjeta en el carrusel; `Enter` abre la tarjeta activa.
- `Esc` cierra la búsqueda, vuelve de la nota a su sección y de ahí a Inicio.
- `Ctrl+K` o `/` abren la búsqueda; dentro, `↑` `↓` mueven el cursor, `Enter` abre y `Esc` cierra.
- Tareas: `Enter` añade la tarea del campo inferior; al editar una fila, `Enter` guarda y `Esc` cancela.
- `Ctrl+,` abre la configuración; los atajos editables se cambian ahí y se guardan en `~/.config/aether.json`.
- `F12` abre DevTools solo con `npm run dev`.
- No hay menú de aplicación: no existen `Ctrl+Q`, `Ctrl+W`, `Ctrl+R` ni zoom por teclado.
- Rutas directas: `#tareas`, `#uni`, `#bandeja`, `#carpeta/12%20Unitec`, `#nota/Tareas.md`.

## Dónde mirar

- `src/modules.js`: registro de secciones; de ahí salen dock, carrusel y rutas.
- `src/components/Splash.jsx`: pantalla de arranque con el gif, el título animado, 2,5 s de retención y 0,35 s de salida.
- `public/aether-loading.webp`: gif del gato convertido a WebP con fondo transparente.
- `src/lib/markdown.js`: Markdown, callouts, fórmulas KaTeX, Cornell y bloques de diagrama.
- `src/lib/notePlugins.js`: hidratación de TikZ y PlantUML después del montaje.
- `scripts/extract-tikzjax.cjs`: saca el motor TikZJax del plugin de Obsidian a `public/tikzjax.js`.
- `electron/vault.cjs`: índice, notas, tareas, búsqueda, portadas y PlantUML.
- `electron/main.cjs`: ventana, protocolo `vault://`, IPC y watcher.
- `electron-builder.yml` y `build/icon.png`: empaquetado AppImage.
- `_assets/aether/covers/`: portadas dentro del vault.

La documentación completa vive en el vault:

`22 Dev/1 Projects/Aether/00 - Instructivo.md`
