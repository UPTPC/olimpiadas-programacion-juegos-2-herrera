# AGENTS.md — Guía Rápida para IA (Arcade Kit Phaser 3)

> **Propósito:** Referencia compacta para que cualquier agente IA trabaje sin explorar todo el repositorio ni desperdiciar tokens.

## 1. Stack y Restricciones Duras
- **Stack:** Phaser 3 + Vite + JavaScript vanilla (ES Modules, **sin TypeScript**).
- **Despliegue:** GitHub Pages con `base: './'` en `vite.config.js` (nunca cambiar a `'/'`).
- **Licencia y Propiedad Intelectual:** GNU GPL v3.0. **Prohibido** añadir imágenes, sprites, fuentes propietarias o audios externos. Todo gráfico es procedural (`Graphics`/`Rectangle`/`Circle`/`generateTexture`) y todo audio se sintetiza con Web Audio API (`src/shared/audio.js`).
- **Sin copyright de terceros:** El juego de laberinto se llama **"Laberinto"** (`maze`), usa personaje propio circular con ojos animados y no referencia a Pac-Man.
- **Idioma de UI y commits:** Español claro, formato Conventional Commits (`feat(snake): ...`, `fix(ui): ...`, `docs: ...`).

## 2. Mapa de Archivos (Salto Directo)
```text
index.html                  # Hub HTML/CSS + contenedor #game-view
vite.config.js              # base: './', outDir: 'dist', chunk phaser separado
vercel.json                 # Preset Vite (buildCommand + outputDirectory dist) para Vercel
package.json                # scripts: dev, build, preview, test
scripts/setup-pages.sh      # Aprovisiona GitHub Pages + rama `produccion` con `gh api`
.github/                    # deploy.yml + check-pages.mjs (soporte dual GitHub Pages / Vercel)
public/favicon.svg|ico      # Ícono local para evitar 404 en consola
src/
├── main.js                 # Catálogo de 9 juegos, modal centrado, carga dinámica import(), mount/destroy
├── style.css               # Paleta neón (#0a0a0f, #00f0ff, #ff00aa, #ffdd00), modal y glassmorphism
├── shared/
│   ├── storage.js          # localStorage: clave `arcade_${gameKey}_highscore`
│   ├── audio.js            # Web Audio API: initAudio(), playBeep(), playNoise(), sfx.*
│   ├── fx.js               # Texturas procedurales, partículas Phaser 3, shakeCamera(), textos flotantes
│   ├── phaserConfig.js     # createPhaserGame() con Scale.FIT y Arcade Physics opcional
│   └── ui.js               # createGameShell() (modal HUD, Escape, bloqueo flechas, Game Over, táctil)
└── games/
    ├── registry.js         # Metadatos y dynamic imports de los 9 juegos
    ├── snake/              # Culebrita: index.js (escena) + logic.js (grid puro)
    ├── tetris/             # Tetris: index.js (escena) + logic.js (matriz 10x20, rotación, líneas)
    ├── plane/              # Avión: index.js (shooter vertical, pooling, power-ups) + logic.js
    ├── car/                # Carro: index.js (3 carriles, turbo/freno, near-miss) + logic.js
    ├── maze/               # Laberinto: index.js (tilemap, chase/frightened) + logic.js
    ├── reflex/             # Reflejos: index.js (spawns con tween, retícula flechas) + logic.js
    ├── breakout/           # Rompebloques: index.js (ladrillos, multibola, bomba) + logic.js
    ├── cross/              # Cruce Neón: index.js (autopistas y ríos de plasma) + logic.js
    └── hockey/             # Hockey Neón: index.js (air hockey, IA por rondas) + logic.js
tests/                      # Pruebas unitarias nativas con `node --test`
```

## 3. Contratos Exactos de Módulos Compartidos

### `src/shared/storage.js`
- `getHighScore(gameKey: string): number`
- `saveHighScore(gameKey: string, score: number): boolean` — devuelve `true` si hay nuevo récord.
- `resetHighScore(gameKey: string): void`

### `src/shared/audio.js`
- `initAudio(): void` — llamar tras primer gesto de usuario (botón "Jugar" o pointerdown).
- `toggleMute(): boolean`, `isMuted(): boolean`
- `sfx`: `coin()`, `eat()`, `hit()`, `explosion()`, `laser()`, `powerup()`, `lineClear(n)`, `nearMiss()`, `gameover()`, `newRecord()`, `click()`.

### `src/shared/fx.js`
- `ensureParticleTexture(scene, key?, size?)`
- `burstParticles(scene, x, y, color?, count?, opts?)`
- `shakeCamera(scene, duration = 200, intensity = 0.01)`
- `showFloatingText(scene, x, y, message, color?)`
- `showNewRecordBanner(scene)` — banner animado `"¡NUEVO RÉCORD!"` en `#ffdd00` + partículas.
- `completeGameOver(scene, gameKey, score, hooks, opts?)` — guarda high score, dispara audio/banner y notifica `hooks.onGameOver`.

### Contrato de Cada Juego (`src/games/<id>/index.js`)
Cada juego exporta:
```js
export function createGame(parent, hooks) {
  // hooks = { onScore(n), onStats(label, value), onGameOver({ score, isNewRecord, delayMs }), registerVirtualInput(fn) }
  // Retorna instancia de Phaser.Game (destruida desde el Hub con game.destroy(true))
}
```

## 4. Reglas de Efectos Obligatorios por Juego
Todo juego DEBE incluir:
1. `shakeCamera(this, ...)` al morir o recibir daño.
2. `burstParticles(...)` en eventos clave (comer, eliminar líneas, explosión, nuevo récord).
3. Sonido sintetizado (`sfx.*`) en acciones y fin de partida.
4. `completeGameOver(this, gameKey, score, this.hooks)` al terminar para persistir récord y lanzar banner `"¡NUEVO RÉCORD!"`.
5. Soporte desktop (teclado/ratón) + móvil (touch/swipe o controles del shell).
6. Limpieza total al destruir la escena (`shutdown` / `destroy`) sin timers ni listeners huérfanos.

## 5. Ramas y Comandos de Verificación
- **Ramas:** `main` (evaluación oficial), `avance` (desarrollo/integración), `produccion` (despliegue GitHub Pages).
- **Tests unitarios:** `npm test`
- **Build producción:** `npm run build` (genera `dist/` con rutas `./assets/...`)
- **Preview local:** `npm run preview`

## 6. Cómo Añadir un Nuevo Juego (3 Pasos)
1. Crear `src/games/<id>/logic.js` (lógica pura) y `src/games/<id>/index.js` exportando `createGame(parent, hooks)`.
2. Registrar entrada en `src/games/registry.js` con `load: () => import('./<id>/index.js')`.
3. Añadir pruebas de lógica pura en `tests/<id>.test.js` y ejecutar `npm test && npm run build`.
