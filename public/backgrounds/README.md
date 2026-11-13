# Fondos

Pon aquí las imágenes, gifs o vídeos que quieras usar como fondo de cada sección
(png, jpg, webp, gif, mp4, webm) y asígnalos en `src/modules.js`:

```js
{ id: 'bandeja', label: 'Bandeja', ..., media: 'bandeja.gif' }
```

Si un módulo no tiene `media`, se dibuja una escena generada con su `palette`.
Los vídeos se reproducen en bucle y sin sonido.
