# Arquitectura Técnica (Referencia Rápida)

## 1. Flujo de Carga, Modal Centrado y Memoria
1. **`index.html` + `src/main.js`** cargan solo el Hub HTML/CSS (`~25 KB` JS+CSS + fuentes locales `.woff2`), sin descargar Phaser hasta pulsar una tarjeta o **Jugar ▶**.
2. Al elegir un juego:
   - Se bloquea el scroll del fondo (`body.modal-open`) y se abre `#game-view` como un **modal centrado** (`position: fixed`, `role="dialog"`, `aria-modal="true"`) manteniendo visible el Hub detrás con blur.
   - `initAudio()` desbloquea `AudioContext` en el gesto del usuario.
   - `createGameShell()` construye la barra HUD compacta, el nodo de montaje ajustado al alto del viewport (`minmax(0, 1fr)`), el selector de controles táctiles (`🎮`), el bloqueo de scroll para flechas/Espacio en fase de captura y el overlay de Game Over.
   - `gameMeta.load()` ejecuta `import('./games/<id>/index.js')` (code-splitting automático de Vite).
   - `createGame(mountEl, hooks)` instancia `Phaser.Game` con `Phaser.Scale.FIT` y audio interno desactivado (`audio: { noAudio: true }`).
3. Al pulsar **✕ Cerrar**, **Escape** o hacer clic fuera de la ventana del modal:
   - `activeGame.destroy(true)` libera canvas, loops, tweens e inputs de Phaser.
   - `activeShell.destroy()` elimina listeners globales (`keydown` en captura, timers) y limpia el DOM, restaurando el foco sobre la tarjeta origen sin perder el scroll del Hub.

## 2. Separación Lógica Pura / Escena Phaser
- Cada juego separa reglas deterministas en `src/games/<id>/logic.js` (sin dependencia de DOM ni Phaser) de la capa visual en `src/games/<id>/index.js`.
- Ventaja: pruebas rápidas en milisegundos con `node --test` y contexto mínimo al depurar reglas.

## 3. Efectos y Cierre Uniforme (`src/shared/fx.js`)
- Texturas generadas en memoria (`ensureParticleTexture`, `ensureCircleTexture`, `make.graphics().generateTexture`).
- Cierre estándar mediante `completeGameOver(scene, gameKey, score, hooks, opts)`:
  1. Evalúa y guarda récord (`saveHighScore`).
  2. Emite fanfarria `sfx.newRecord()` + banner `"★ ¡NUEVO RÉCORD! ★"` o `sfx.gameover()`.
  3. Notifica a `hooks.onGameOver` para desplegar el overlay final.
