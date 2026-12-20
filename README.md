# Aether

Panel personal de escritorio para el vault de Obsidian. Electron + React + Tailwind, pensado para Arch + Hyprland.

La app lee el vault como fuente principal de datos: carrusel de carpetas numeradas, tablero de tareas, explorador de carpetas, bandeja, buscador, lector de notas, visor de PDF, visor de imágenes, una sección de Manuales editables, una terminal integrada con PTY real (en el dock y en cada nota) y un Git Workspace de solo lectura para repositorios locales y remotos de GitHub. Escribe `Tareas.md` (marcar, añadir y editar tareas, incluida la creación de materias desde el formulario), `_assets/aether/state/tareas.json` (hora de cada tarea completada, para borrarla a las 24 h) y las notas nuevas creadas desde la paleta. La creación y la papelera operan directamente sobre el vault sin iniciar Obsidian; la edición de contenido se hace en Obsidian o en la terminal.

El watcher solo refresca la interfaz por cambios que Aether consume: Markdown, imágenes, vídeos, PDF y directorios. Archivos auxiliares como `.blackboard` se ignoran para que dibujar en Obsidian no haga parpadear Aether.

El lector renderiza Markdown, callouts, columnas, tablas con la alineación declarada, fórmulas con KaTeX, TikZ con TikZJax y PlantUML con el jar local (o el servidor configurado). Cada bloque de código tiene un botón para copiar su fuente; también funciona después de renderizar TikZ y PlantUML. `Ctrl+T` abre un selector para leer una segunda nota —también puede ser la misma—: el banner se divide en diagonal y cada columna conserva desplazamiento independiente. Dentro de la división, `s` y luego `h`/`l` cambian de panel y `Ctrl+W` cierra el activo. `Ctrl+Alt+P` o **Presentar** convierte la nota o panel activo en diapositivas; una línea `---` separa cada slide. Flechas, espacio, inicio/fin, pantalla completa y `Esc` controlan la presentación. `Ctrl+Shift+F` entra al modo Focus. `Alt+←` y `Alt+→` recorren el historial general de secciones, carpetas, notas y visores; los botones laterales del mouse hacen lo mismo. `Ctrl+←` y `Ctrl+→` se limitan a las notas visitadas. La paleta de `Ctrl+P` crea marcadores en la posición actual de lectura y permite abrirlos o eliminarlos; se guardan en `~/.config/aether.json`. La sección **Manuales** edita notas Markdown del vault. Se pueden abrir varias instancias a la vez, cada una con su ventana y sus terminales.

Los bloques de código con un lenguaje reconocido (`csharp`, `c#`, `js`, `node`, `python`, `bash`, entre otros) se colorean automáticamente. El botón **Copiar** entrega el mismo texto sin formato. Si el lenguaje se omite o no se reconoce, el bloque se sigue mostrando como texto normal.

## Instalar

Requisitos: Linux, Node 22 (o `^20.19`; el `.nvmrc` pide 22), npm y `rg` (ripgrep) para la búsqueda global de texto. Opcional para diagramas: `java`, `dot` (Graphviz) y el jar de PlantUML del vault. La terminal usa `node-pty`, que se compila al instalar: hacen falta `python`, `make` y `g++` (las prebuilds no incluyen linux-x64). `node-pty` ya está aprobado en `allowScripts` de `package.json`, así que `npm ci` ejecuta su script sin preguntar.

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

Los binarios publicados están en [GitHub Releases](https://github.com/WildKyuri/aether/releases). El AppImage supera el límite de 100 MB para archivos normales del repositorio, por lo que se adjunta a la release correspondiente y no se versiona dentro de `release/`.

```bash
npm run pack         # release/Aether-0.1.10-x86_64.AppImage
npm run pack:dir     # solo release/linux-unpacked/ (prueba rápida)
```

El AppImage es autocontenido: no necesita Node ni `node_modules` en la máquina destino. Se copia, se le da permiso de ejecución y se abre.

```bash
chmod +x Aether-0.1.10-x86_64.AppImage
./Aether-0.1.10-x86_64.AppImage
```

Si el sistema no tiene FUSE: `./Aether-0.1.10-x86_64.AppImage --appimage-extract-and-run`. El primer arranque pide el vault igual que `npm start`. `release/` y `node_modules/` están en `.gitignore`; no se comparten por git.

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

electron-builder necesita crear enlaces simbólicos para el icono del AppImage. Si el proyecto está en NTFS u otro sistema que no los admita, `scripts/pack-appimage.cjs` detecta el caso, construye temporalmente en `~/.cache/aether-build/` y copia el AppImage y `latest-linux.yml` a `release/`. La copia pasa por un archivo temporal y un rename atómico, por lo que también funciona si el AppImage anterior sigue abierto; evita tanto `ENOENT ... symlink ... aether.png` como `ETXTBSY`. No hay que mover el repositorio ni ejecutar electron-builder directamente.

El nombre sale de `version` en `package.json`, así que dos builds seguidos sobrescriben el mismo archivo. Para conservar el anterior:

```bash
npm version patch --no-git-tag-version   # 0.1.9 → 0.1.10
npm run pack                             # Aether-0.1.10-x86_64.AppImage
```

Tus datos quedan fuera del paquete: la configuración en `~/.config/aether.json` y las notas y manuales en el vault. Se pueden abrir varias instancias al mismo tiempo —no hay bloqueo de instancia única—; cada una tiene su ventana y sus terminales, pero todas comparten `aether.json`, así que evita editar ajustes en dos ventanas a la vez. La instancia abierta sigue con el código con el que se lanzó.

Para el desarrollo diario no hace falta el AppImage: `npm start` compila y abre el código actual, y `npm run dev` recarga con Vite.

## Manuales

La sección `#manuales` del dock (`Ctrl+5`) reúne los instructivos del vault. El cuerpo se renderiza con el mismo motor que las notas.

- **Nuevo manual** y **Editar** escriben las notas del vault. **Eliminar** las mueve a `.trash` después de confirmar, si Obsidian está configurado para usar la papelera local.
- En un vault sin manuales anteriores se siembran diez instructivos: seis de Aether y cuatro convertidos desde Eww.
- La sección usa `_assets/aether/covers/instrucciones.jpg` como portada. Los atajos de los cheatsheets conservan keycaps con el estilo de Aether; al editar se pueden crear con `{{key:Ctrl}}`.
- Se guardan como archivos `.md` en `_assets/aether/manuales/`, dentro del vault. Puedes editarlos también en Obsidian. Si cambias el título desde Aether, se conserva el nombre del archivo para mantener los enlaces.
- La primera apertura importa los manuales guardados en `~/.config/aether.json` al vault configurado, conservando su Markdown y dejando allí el JSON anterior como respaldo. Si borras todos los manuales, la lista queda vacía.
- El filtro de la izquierda busca en el título y el cuerpo. `Esc` cierra el editor o cancela una eliminación sin salir de la sección.
- La carpeta de Ventas sigue disponible dentro de `Uni`; solo cambió el acceso directo del dock.

## Enlaces internos

El lector resuelve los enlaces de Obsidian sin abrir la app:

- `[[Nota]]` y `[[Nota|texto]]` abren la nota; también acepta la ruta con `.md`.
- `[[#Sección]]` salta a un encabezado de la nota abierta, así que sirve para índices escritos como lista de enlaces.
- `[[Nota#Sección]]` abre la nota y salta a esa sección.
- `![[imagen.png]]` y `![[video.mp4]]` incrustan el archivo; el ancho opcional va como `![[imagen.png|180]]`.

El salto se repite mientras cargan imágenes y diagramas, porque cambian la altura de la página; cualquier desplazamiento manual cancela esa corrección. Si dos notas del vault comparten el mismo nombre, `[[Nota]]` abre la primera que aparece en el índice: en ese caso conviene escribir la ruta.

## Terminal

Dos accesos, una misma implementación (PTY real con `node-pty` y xterm.js):

| Dónde | Sesión | Carpeta de trabajo | Vida |
| --- | --- | --- | --- |
| Dock → **Terminal** | `main` | Raíz del vault | Persiste al cambiar de sección; el botón **Reiniciar** la reemplaza |
| Nota → tarjeta **Terminal** | `note` | Carpeta de la nota | Se abre como panel flotante y se cierra con la X, al salir de la nota o al cambiar a otra nota |

- La terminal del dock ocupa la página completa; la de la nota es un panel flotante abajo a la derecha, encima del dock.
- El proceso vive en el proceso principal de Electron; el renderer solo pinta y reenvía teclas. Al desmontar la vista no se pierde la sesión del dock: el búfer de 200 KB se repinta al volver.
- Con el foco dentro de la terminal, los atajos globales (`Esc`, `Ctrl+K`, `/`, `Ctrl+,`) no se disparan: las teclas van al shell. Las excepciones son `Ctrl+1…0` (secciones del dock) y el atajo de la terminal de la nota, que son de la interfaz. Para salir del dock, usa el dock o la X del panel.
- La terminal de la nota se abre y cierra con un atajo configurable (`Ctrl+Shift+T` por defecto); la tarjeta bajo «Atajos» muestra la combinación.
- `node-pty` es una dependencia de producción y viaja en el AppImage desempaquetada del asar (`asarUnpack` en `electron-builder.yml`), porque carga `pty.node`.
- Shell y apariencia salen del **perfil de terminal** elegido en Configuración. El perfil se lee al abrir cada sesión, así que un cambio se nota al abrir o reiniciar la terminal; las sesiones abiertas conservan su shell.
- Perfiles: **foot** (`foot.ini`), **kitty** (`kitty.conf`), **alacritty** (`alacritty.toml`), **ghostty** (`config`) y **Aether** (tema propio, sin archivo). **Automático** usa el primero que exista en ese orden.
- Del perfil se heredan fuente y tamaño, interlineado, forma y parpadeo del cursor, scrollback y los 16 colores. Lo que el perfil no define usa los valores por defecto de ese emulador.
- El shell se resuelve en orden: `AETHER_SHELL`, el elegido en Configuración (`auto`, `fish`, `bash`, `zsh` u otro comando con argumentos), el `shell` del perfil, `$SHELL`, fish y bash. Si el elegido no está instalado, cae al siguiente y la interfaz lo marca.
- La paleta final no la impone Aether: fish/zsh aplican la suya por OSC 4/10/11 al arrancar (Caelestia lo hace desde `sequences.txt`) y xterm.js la aplica. El perfil define el fondo y los colores previos al primer prompt.
- Limitaciones: `alpha` y `blur` de foot no se replican (xterm.js no tiene transparencia de fondo real); el resto sí.
- `TERM=xterm-256color`, `COLORTERM=truecolor`.

## Git Workspace

Sección `#git` del dock (grupo 0 y `Ctrl+7`), organizada en **Locales**, **GitHub** y **Vinculados**. Cada repositorio ofrece **Proyectos**, **Historial** y **Cambios**.

- **Locales** trabaja solo con repositorios registrados o detectados dentro de carpetas autorizadas; no recorre el sistema. Muestra ruta, rama, último commit, estado, archivos modificados, worktrees, historial y diff.
- **GitHub** usa `gh` y su API para listar los repositorios accesibles de la cuenta activa —públicos, privados y de organizaciones según sus permisos— sin clonarlos. Muestra metadatos, ramas, commits y diferencias por commit o archivo.
- **Vinculados** reúne sin duplicados los proyectos locales y remotos que tienen documentación del vault. Un remoto `github.com/owner/repo` se asocia automáticamente con una copia local cuyo `origin` apunta al mismo nombre.
- **Historial** dibuja un grafo interactivo a partir de los hashes y padres reales de cada commit: carriles de colores, bifurcaciones, merges, ramas remotas, ramas locales y tags. Permite filtrar por rama, buscar dentro de los commits cargados, abrir un commit y cargar el historial en bloques de 100 sin bloquear la interfaz. Durante una búsqueda los resultados se muestran desconectados para no dibujar relaciones falsas entre commits ocultos.
- **Cambios** abre automáticamente el working tree completo en Locales —incluidos archivos sin seguimiento— y la punta de la rama elegida en GitHub. Distingue cambios actuales, commit individual y comparación base → destino; conserva esa selección al alternar con Historial y al volver de una nota vinculada.
- Cada commit muestra hash, mensaje completo, autor, correo, fecha, refs, padres y archivos. La comparación usa `git diff base target` localmente y el endpoint `compare` en GitHub; también resuelve comparaciones inversas cuando la API no entrega archivos en dirección `behind`.
- El diff alterna entre vista lado a lado y unificada, con números de línea, estados, renombres, binarios y selección individual. El renderer limita la vista conjunta a 3 MB y 4.000 filas; para continuar se elige un archivo, mientras los servicios aplican límites de salida y GitHub reutiliza su caché en memoria.
- La documentación vinculada se puede abrir desde Cambios sin perder el commit o la comparación activa.
- **Vincular documentación** admite notas individuales y carpetas dinámicas. Una carpeta incluye recursivamente sus Markdown actuales y futuros; si una ruta desaparece, el vínculo se conserva hasta que se retire manualmente.
- El catálogo, el repositorio activo y los vínculos locales viven en `gitWorkspace` de `~/.config/aether.json`; nunca se escriben en Markdown.
- La caché remota vive en `githubWorkspace` del mismo archivo: metadatos del catálogo, fecha de actualización y vínculos. El historial, las ramas y los diffs se cachean solo en memoria. No se guarda ningún token.
- Una nota vinculada muestra una tarjeta **Git** en su aside, fuera del banner, con un botón para abrir el proyecto sin duplicar sus fuentes.
- **Abrir terminal** reutiliza la sesión `main`: si ya está viva, envía `cd` a la carpeta del repositorio local; si no, la inicia ahí. Solo acepta rutas absolutas registradas.
- Todo es de solo lectura. La fuente local ejecuta consultas Git con `GIT_OPTIONAL_LOCKS=0`; la remota ejecuta `gh auth status` y `gh api` con prompts desactivados. No hace commit, push, checkout, clone ni operaciones de escritura en GitHub.
- Aether reutiliza la autenticación de `gh` del sistema. **Iniciar sesión** o **Cambiar sesión** permanece disponible: permite activar otra cuenta guardada con `gh auth switch`, añadir una mediante `gh auth login --web --clipboard` o reautenticar la activa con `gh auth refresh --clipboard`. Como `gh` corre sin TTY, Aether abre explícitamente `https://github.com/login/device`; GitHub CLI copia el código temporal y administra la credencial. **Cancelar autenticación** aborta de inmediato el proceso pendiente sin modificar la sesión anterior. Aether no recibe ni almacena tokens; si falta el ejecutable, solo muestra la instrucción para instalar GitHub CLI.
- Accesos: `Ctrl+Shift+G` (configurable), la acción **Abrir Git Workspace** de la paleta y el dock. Los servicios viven en `electron/git-workspace.cjs` y `electron/github-workspace.cjs`; la pantalla, en `src/screens/GitWorkspace.jsx`.

## Buscador

`Ctrl+K` (o `/` fuera de un campo) abre un modal con cinco modos; `Tab` y `Shift+Tab` recorren las pestañas.

| Modo | Qué busca | Acción |
| --- | --- | --- |
| **Notas** | Notas por nombre o ruta; sin consulta muestra las recientes | Abre la nota |
| **Rutas** | Carpetas, PDF e imágenes por nombre y ruta; la consulta vacía lista las carpetas de la raíz | Abre la carpeta en su sección o el archivo en su visor |
| **Imágenes y PDF** | Solo imágenes y PDF por nombre o ruta; sin consulta pide escribir | Abre el archivo en su visor |
| **Texto** | Contenido literal de todos los Markdown mediante `rg --json`, sin distinguir mayúsculas; muestra nota, línea y fragmento | Abre la nota y continúa la misma búsqueda dentro de ella |
| **Reemplazar** | Vista previa por archivo y línea, con texto anterior/nuevo y selección individual | Exige una segunda confirmación y modifica solo las notas marcadas |

- Los resultados de rutas e imágenes/PDF se agrupan en carpetas y archivos, con su ubicación y el tamaño del archivo.
- Una carpeta hereda la sección del dock si pertenece a su rama (`Uni`, `Dev`, `La IA`); el resto usa `carpeta/<ruta>`.
- Los vídeos no aparecen: todavía no tienen visor.
- `vault.paths(q)` y `vault.textSearch(q)` viven en `electron/vault.cjs`; el segundo ejecuta ripgrep sin shell, limita la salida a 120 coincidencias y excluye `.obsidian`, `.trash`, `.stversions` y `node_modules`. El modo Imágenes y PDF reutiliza `vault.paths(q)` y muestra solo sus archivos.
- Dentro de una nota, `Ctrl+F` abre una barra local. Resalta sin modificar el DOM, muestra `actual/total`, usa `Enter` y `Shift+Enter` para avanzar o retroceder y `Esc` para cerrar sin salir del lector. En pantalla dividida busca en el panel activo.
- El reemplazo global es literal e insensible a mayúsculas, admite reemplazo vacío, limita la operación a 100 notas y revierte los archivos ya escritos si una escritura posterior falla.

## PDF e imágenes

El explorador muestra una sección **Imágenes y PDF** arriba de las notas, con las imágenes y los PDF sueltos de la carpeta actual (los vídeos quedan fuera: solo se usan como portada del carrusel). Un clic abre el visor correspondiente en su propia pantalla, con la cabecera y el dock intactos.

| Archivo | Ruta | Visor |
| --- | --- | --- |
| PDF | `#pdf/<ruta>` | Visor nativo de Chromium en un iframe sobre `vault://asset`; miniaturas, zoom, búsqueda, paginación, descarga e impresión |
| Imagen | `#imagen/<ruta>` | Galería de la carpeta con miniaturas, flechas, zoom con rueda o botones y arrastre |

- **Abrir fuera** lanza el archivo con la aplicación del sistema (`shell.openPath`); **Mostrar en carpeta** lo revela en el gestor de archivos.
- La flecha del visor y `Esc` vuelven a la carpeta del archivo; si está en la raíz, a Inicio.
- En el visor de imágenes, `←` `→` cambian de imagen, `+` `-` acercan o alejan y `0` ajusta. El 100 % equivale a ver la imagen completa en la ventana.
- El PDF se abre ajustado al ancho (`#view=FitH`). No hace falta `plugins: true`: el visor nativo renderiza con la configuración actual de la ventana.
- El botón de luna/sol del lector y **Configuración → Apariencia y rendimiento → Modo oscuro en PDFs** controlan el mismo ajuste. Invierte las páginas y miniaturas sin modificar el archivo. Está apagado por defecto y se guarda como `appearance.pdfDark` en `~/.config/aether.json`. Al cambiarlo, la sombra del borde puede conservar el color anterior hasta que cambie la escala del visor.
- La lista `media` sale de `vault.list()`; el índice marca cada archivo con `kind`, `dir`, `mtimeMs` y `size`.

## Paleta de comandos

`Ctrl+P` o el botón con el símbolo de comando en la cabecera abre una paleta filtrable. `↑` `↓` cambian la selección, `Enter` ejecuta y `Esc` cierra. Las acciones sobre «la nota abierta» solo se habilitan dentro del lector.

- Copiar al portapapeles el Markdown completo de la nota abierta, incluido el frontmatter.
- Elegir cualquier nota por nombre o ruta y copiarla.
- Crear una nota: elegir carpeta, validar el nombre, crear un Markdown vacío sin sobrescribir duplicados y abrirlo directamente en Aether, sin iniciar Obsidian.
- Mover una nota, `.excalidraw`, `.canvas` o archivo oculto a `.trash`, siempre después de una confirmación explícita.
- Abrir una nota elegida en Aether.
- Abrir la nota actual en Obsidian o mostrarla en el gestor de archivos.
- Exportar la nota actual o cualquier nota elegida a PDF, con su tema o en modo impresión.
- Añadir un marcador en la posición actual, abrir uno guardado o eliminarlo. El marcador guarda la nota, el encabezado visible y el desplazamiento exacto.

La exportación reutiliza `~/.config/fish/functions/oexport.fish` sin modificarla. Aether pasa la ruta elegida como primer argumento; `oexport` abre esa nota y ejecuta Better Export PDF dentro de Obsidian. Si Obsidian no está abierto, Aether lo inicia y espera a que carguen sus plugins. El PDF se guarda en `$OB_EXPORT_DIR` o, si esa variable no existe, en `~/Documentos`. Esta acción necesita `fish`, Obsidian CLI, Better Export PDF y los helpers externos de `oexport`.

Fuera de las dos exportaciones PDF, ninguna acción de Aether inicia Obsidian. La papelera mueve directamente a `.trash`, conserva la estructura de carpetas y añade un sufijo numérico si ya existe un archivo con el mismo nombre.

Crear y mover a la papelera reproducen las reglas de `onew` y `odel` con formularios nativos; no ejecutan sus menús `fzf` ni modifican las funciones fish. El proceso principal vuelve a validar todas las rutas. La papelera solo se habilita si `.obsidian/app.json` declara `"trashOption": "local"` y llama `obsidian delete` sin `permanent`.

## Configuración

El engranaje de la cabecera, o `Ctrl+,`, abre el modal de configuración. Los dieciséis atajos editables incluyen búsqueda global/local, paleta, Git Workspace, navegación general, historial de notas, pantalla dividida, presentación, Focus, carrusel y terminal. Se reasignan con clic y pulsación, con validación de duplicados y teclas reservadas.

## Rendimiento

- Las pantallas y modales se cargan con `React.lazy()` al abrirlos. Terminal, nota, KaTeX, búsqueda y visores no forman parte del bundle inicial.
- Inicio monta únicamente la tarjeta activa y sus dos laterales; los vídeos laterales quedan pausados.
- El índice del vault permanece en memoria y se actualiza por archivo. Solo un cambio de carpeta obliga a recorrer de nuevo la estructura.
- Las notas complejas usan un Web Worker temporal para `marked` y KaTeX; cambiar de nota cancela el trabajo obsoleto.
- Imágenes y miniaturas cargan de forma diferida. `vault://` sirve imágenes y PDF por stream y admite rangos.
- El bundle principal pasó de 1.21 MB a unos 393 KB. En la medición del equipo RTX, Inicio pasó de 36–37 % a 10 % de GPU con transparencia; en modo opaco, el proceso quedó sin carga GPU medible en la muestra.

**Terminal** tiene dos selectores: shell (`Automático`, `fish`, `bash`, `zsh` u `Otro…` con un comando libre, por ejemplo `/usr/bin/zsh -l`) y apariencia (`Automático`, foot, kitty, alacritty, ghostty o Aether). Los perfiles sin archivo aparecen como «sin configurar» y caen al tema de Aether. Debajo se muestra lo que está en uso: shell, perfil y fuente. Se guarda en `terminal: { shell, profile }` dentro de `~/.config/aether.json` y se aplica al abrir o reiniciar la terminal.

Los fijos incluyen `Ctrl+1…9` y `Ctrl+0`: saltan a las secciones del dock en su orden (Inicio, Tareas, Uni, Dev, Manuales, Bandeja, Git, Terminal, La IA y Aprendido). Funcionan también con el foco en la terminal y no se pueden reasignar.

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
- `Esc` cierra la búsqueda, vuelve de la nota a su sección, de un visor a su carpeta y de ahí a Inicio.
- `Ctrl+K` o `/` abren la búsqueda global; dentro, `Tab` cambia entre Notas, Rutas, Imágenes y PDF, Texto y Reemplazar. Salvo Reemplazar, usan `↑` `↓` y `Enter`; Reemplazar usa selección y doble confirmación.
- `Ctrl+F` busca dentro de la nota o del panel activo; `Enter` avanza, `Shift+Enter` retrocede y `Esc` cierra la barra.
- `Ctrl+P` abre la paleta de comandos; se puede reasignar en Configuración.
- `Ctrl+Shift+G` abre Git Workspace; se puede reasignar en Configuración. Dentro de la terminal no se dispara.
- `Alt+←` y `Alt+→` retroceden o avanzan por el historial general de pantallas: secciones, carpetas, el lector y visores. Varias lecturas consecutivas cuentan como una sola pantalla, así que alternar entre notas no obliga a repetir esos saltos para volver a la carpeta. Los botones laterales del mouse hacen lo mismo.
- `Ctrl+←` y `Ctrl+→` vuelven a la nota anterior o avanzan a la siguiente; solo guardan lecturas de notas, no carpetas ni visores.
- Tareas: `Enter` añade la tarea del campo inferior; al editar una fila, `Enter` guarda y `Esc` cancela.
- Pantalla dividida: `s` y luego `h`/`l` cambian de panel (la secuencia caduca en un segundo) y `Ctrl+W` cierra el panel activo.
- `Ctrl+Shift+F` entra o sale del modo Focus dentro de una nota; `Esc` también sale.
- Paleta de comandos: además de las acciones de archivos, crea un marcador en la posición actual, abre uno guardado o elimina el elegido.
- Visor de imágenes: `←` `→` cambian de imagen, `+` `-` acercan o alejan y `0` ajusta a la ventana.
- `Ctrl+,` abre la configuración; los atajos editables se cambian ahí y se guardan en `~/.config/aether.json`.
- `F12` abre DevTools solo con `npm run dev`.
- Dentro de la terminal, las teclas son del shell: los atajos globales quedan en pausa.
- No hay menú de aplicación: no existen `Ctrl+Q`, `Ctrl+R` ni zoom por teclado.
- Rutas directas: `#manuales`, `#tareas`, `#uni`, `#bandeja`, `#git`, `#carpeta/12%20Unitec`, `#nota/Tareas.md`, `#pdf/07%20Flores/Lotus.pdf`, `#imagen/22%20Dev/Electronica/04%20LabBoards/labboard_v3_36x36_exact.png`.

## Dónde mirar

- `src/modules.js`: registro de secciones; de ahí salen dock, carrusel y rutas.
- `src/components/Splash.jsx`: pantalla de arranque con el gif, el título animado, 2,5 s de retención y 0,35 s de salida.
- `public/aether-loading.webp`: gif del gato convertido a WebP con fondo transparente.
- `src/lib/markdown.js`: Markdown, callouts, fórmulas KaTeX, Cornell y bloques de diagrama.
- `src/lib/markdown.worker.js`: parseo temporal de notas complejas fuera del renderer.
- `src/lib/appearance.js`: valores por defecto y validación de apariencia.
- `src/lib/notePlugins.js`: hidratación de TikZ y PlantUML después del montaje.
- `src/lib/terminal.js`: sesiones PTY en el renderer, búfer de 200 KB y suscripciones.
- `src/components/Terminal.jsx`: xterm.js sobre una sesión (`main` o `note`).
- `src/screens/Terminal.jsx`: página de la terminal del dock.
- `src/screens/Manuals.jsx`: lista, lector y editor de los manuales de Aether.
- `src/lib/manuals.js`: manuales iniciales y generación de identificadores.
- `src/screens/GitWorkspace.jsx`: Proyectos, Historial y Cambios de Git Workspace.
- `src/components/GitHistoryGraph.jsx`: grafo de commits, referencias y carga incremental.
- `src/components/GitDiffViewer.jsx`: diff lado a lado y unificado con números de línea.
- `src/lib/gitGraph.js`: cálculo de carriles exclusivamente desde hashes y padres reales.
- `src/lib/gitDiff.js`: parser de parches Git para las dos vistas del diff.
- `src/components/Search.jsx`: buscador global con Notas, Rutas, Imágenes y PDF, Texto y Reemplazar.
- `src/components/Presentation.jsx`: presentación Markdown por diapositivas.
- `src/components/CommandPalette.jsx`: acciones sobre la nota actual o una nota elegida.
- `src/screens/Pdf.jsx`: visor de PDF con el motor nativo de Chromium.
- `src/screens/Image.jsx`: galería de imágenes con zoom, arrastre y miniaturas.
- `src/lib/format.js`: tamaño legible de los archivos del vault.
- `scripts/extract-tikzjax.cjs`: saca el motor TikZJax del plugin de Obsidian a `public/tikzjax.js`.
- `electron/vault.cjs`: índice incremental, notas, tareas, búsqueda, portadas y PlantUML.
- `electron/main.cjs`: ventana, protocolo `vault://`, IPC, watcher y proceso PTY.
- `electron/command-actions.cjs`: validación segura de crear/papelera y puente con `oexport`.
- `electron/terminal-config.cjs`: lectores de foot, kitty, alacritty y ghostty, resolución del shell y tema de xterm.
- `electron/git-workspace.cjs`: catálogo, raíces autorizadas, estado, historial, diff y vínculos de Git Workspace.
- `electron/github-workspace.cjs`: estado de `gh`, caché remota, ramas, commits, diferencias y vínculos de GitHub.
- `electron/preload.cjs`: puente `window.aether` (vault, terminal, Git y ajustes).
- `electron-builder.yml` y `build/icon.png`: empaquetado AppImage.
- `_assets/aether/covers/`: portadas dentro del vault.

La documentación completa vive en el vault:

`22 Dev/1 Projects/Aether/00 - Instructivo.md`
