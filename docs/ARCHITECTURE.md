# Arquitectura Técnica (Referencia Rápida)

## 1. Flujo de Carga y Memoria
1. **`index.html` + `src/main.js`** cargan solo el Hub HTML/CSS (`~25 KB` JS+CSS + fuentes locales `.woff2`), sin descargar Phaser hasta pulsar **Jugar ▶**.
2. Al pulsar **Jugar ▶**:
   - `initAudio()` desbloquea `AudioContext` en el gesto del usuario.
   - `createGameShell()` construye la barra HUD, el nodo de montaje, controles táctiles y el modal de Game Over.
   - `gameMeta.load()` ejecuta `import('./games/<id>/index.js')` (code-splitting automático de Vite).
   - `createGame(mountEl, hooks)` instancia `Phaser.Game` con `Phaser.Scale.FIT` y audio interno desactivado (`audio: { noAudio: true }`).
3. Al pulsar **Volver al Hub**:
   - `activeGame.destroy(true)` libera canvas, loops, tweens e inputs de Phaser.
   - `activeShell.destroy()` elimina listeners globales (`keydown`, timers) y limpia el DOM.

## 2. Separación Lógica Pura / Escena Phaser
- Cada juego separa reglas deterministas en `src/games/<id>/logic.js` (sin dependencia de DOM ni Phaser) de la capa visual en `src/games/<id>/index.js`.
- Ventaja: pruebas rápidas en milisegundos con `node --test` y contexto mínimo al depurar reglas.

## 3. Efectos y Cierre Uniforme (`src/shared/fx.js`)
- Texturas generadas en memoria (`ensureParticleTexture`, `ensureCircleTexture`, `make.graphics().generateTexture`).
- Cierre estándar mediante `completeGameOver(scene, gameKey, score, hooks, opts)`:
  1. Evalúa y guarda récord (`saveHighScore`).
  2. Emite fanfarria `sfx.newRecord()` + banner `"★ ¡NUEVO RÉCORD! ★"` o `sfx.gameover()`.
  3. Notifica a `hooks.onGameOver` para desplegar el overlay final.
