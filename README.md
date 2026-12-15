# Nombre del Proyecto
Juegos Retros

# Nombre del Equipo
Herrera

# Integrantes
- JESUMINISTROSYMAS (@jesymca)

# Descripción del Proyecto
Kit de 9 juegos Retro Arcade construidos con **Phaser 3 + Vite + JavaScript vanilla**, carga instantánea dentro de un **modal centrado**, soporte completo de **teclas de flecha (`↑ ↓ ← →`)** en todo el catálogo, gráficos 100% procedurales (sin sprites ni archivos externos), síntesis de sonido por **Web Audio API** y récords locales en `localStorage`.

# Despliegue
- **Repositorio oficial:** https://github.com/UPTPC/olimpiadas-programacion-juegos-2-herrera
- **Olimpiada:** Olimpiadas de Programación de Juegos 2027
- **Rama de despliegue en tiempo real:** `produccion`
- **URL de despliegue en vivo:** `https://uptpc.github.io/olimpiadas-programacion-juegos-2-herrera/` *(activar GitHub Pages → GitHub Actions en Settings → Pages)*

# Tecnologia Utilizada
- **Motor 2D:** Phaser 3 (`phaser`) con física Arcade y gráficos procedurales (`Graphics`, `Rectangle`, `Circle`, `TileSprite`).
- **Empaquetador:** Vite (`base: './'` para rutas relativas en GitHub Pages y code-splitting por juego).
- **Lenguaje:** JavaScript vanilla (ES Modules).
- **Audio:** Síntesis programática mediante Web Audio API (`src/shared/audio.js`).
- **Estilos y Fuentes:** CSS neón/glassmorphism con fuentes libres SIL OFL (`@fontsource/rajdhani` y `@fontsource/inter`).
- **Pruebas:** Node Test Runner nativo (`node --test`).

## Catálogo de Juegos Incluidos
| Juego | Ruta | Mecánica Principal | Clave High Score |
| :--- | :--- | :--- | :--- |
| **Culebrita** | `src/games/snake/` | Grid 20×20, cola de giros, acelera cada 5 comidas, slow-mo 300ms | `arcade_snake_highscore` |
| **Tetris** | `src/games/tetris/` | Matriz 10×20, rotación con wall-kick, ghost piece, combos y flash | `arcade_tetris_highscore` |
| **Avión** | `src/games/plane/` | Space shooter vertical, pooling, oleadas, disparo triple, láser y escudo | `arcade_plane_highscore` |
| **Carro** | `src/games/car/` | Carrera infinita en 3 carriles, turbo/freno (`↑`/`↓`), monedas y *near miss* | `arcade_car_highscore` |
| **Laberinto** | `src/games/maze/` | Personaje propio con ojos animados, orbes y perseguidores *chase/frightened* | `arcade_maze_highscore` |
| **Reflejos** | `src/games/reflex/` | Objetivos neón, 3 vidas, racha multiplicadora y retícula láser con flechas | `arcade_reflex_highscore` |
| **Rompebloques** | `src/games/breakout/` | Bloques multi-HP, bombas en cadena, multibola, láser, pulso (`↑`) e imán (`↓`) | `arcade_breakout_highscore` |
| **Cruce Neón** | `src/games/cross/` | Cruce infinito de autopistas y ríos de plasma con plataformas móviles | `arcade_cross_highscore` |
| **Hockey Neón** | `src/games/hockey/` | Air hockey 2D con estela dinámica, orbes turbo y rival IA por rondas | `arcade_hockey_highscore` |

## Comandos Rápidos y Despliegue
```bash
npm install        # Instalar dependencias
npm run dev        # Servidor local de desarrollo
npm test           # Ejecutar pruebas unitarias de lógica pura
npm run build      # Compilar en dist/ con base relativa './'
npm run preview    # Previsualizar dist/ localmente
```

- **Documentación para IA y desarrolladores (ahorro de tokens):** consultar [AGENTS.md](./AGENTS.md), [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) y [docs/GAMES_SPEC.md](./docs/GAMES_SPEC.md).
- **Despliegue automático (GitHub Pages o Vercel):**
  - **GitHub Pages:** [.github/workflows/deploy.yml](./.github/workflows/deploy.yml) compila y despliega `dist/` al hacer `push` a `produccion`. Para habilitar Pages y autorizar `produccion` automáticamente en cada repositorio nuevo utiliza el *Organization Secret* `GITHUB_TOKEN_OLIMPIADAS` (o `PAGES_ADMIN_TOKEN`), o ejecuta `./scripts/setup-pages.sh`.
  - **Vercel:** incluye [vercel.json](./vercel.json) (`vite` → `dist`); conecta el repo y define `produccion` como *Production Branch*. El workflow de GitHub omite Pages en verde si Pages no está activo o si `DEPLOY_TARGET=vercel`.

---

## Reglas Oficiales de Participación y Evaluación

### 1. Licencia de Software Libre
Todo el código fuente, documentación y entregables de este repositorio deben publicarse y mantenerse bajo la **Licencia Pública General de GNU v3.0 (GNU GPL v3.0)**.

### 2. Propiedad Intelectual de Terceros
Se sugiere y advierte estrictamente **no utilizar audios, músicas, imágenes, tipografías ni videos que violen derechos de propiedad intelectual de terceros**. El uso de recursos sin licencia o con derechos de autor restringidos puede ser **causal directa de descalificación** de la competencia. Utiliza únicamente recursos propios, libres de regalías o con licencias compatibles verificables.

### 3. Criterios de Evaluación del Desarrollo
Durante la competencia se evaluará de forma continua:
- **Historial y calidad de los commits** (mensajes claros, progresión real del trabajo y participación de los integrantes).
- **Organización de las ramas** y flujo de integración.
- **Limpieza, orden y documentación** del código en producción.

### 4. Estructura y Uso Obligatorio de Ramas
- **`main` (Rama de Evaluación):** **Siempre se evalúa únicamente lo entregado en la rama `main`.** Asegúrate de fusionar (`merge`) aquí la versión estable y funcional antes del cierre de la competencia.
- **`avance` (Opcional):** Pueden utilizar de forma opcional una rama llamada `avance` para integrar y probar adelantos del equipo antes de pasarlos a `main`.
- **`produccion` (Despliegues en tiempo real):** Para realizar despliegues en tiempo real (Vercel, GitHub Pages u otro entorno), deben utilizar una rama llamada `produccion`.

---

## Guía Rápida de Trabajo con Git (HTTPS)

1. **Aceptar la invitación:** Antes de hacer `push`, acepta la invitación al repositorio en https://github.com/UPTPC/olimpiadas-programacion-juegos-2-herrera/invitations.
2. **Clonar el repositorio:**
   ```bash
   git clone https://github.com/UPTPC/olimpiadas-programacion-juegos-2-herrera.git
   cd olimpiadas-programacion-juegos-2-herrera
   ```
   *(Al hacer `push` por HTTPS, utiliza tu usuario de GitHub y tu Personal Access Token o el gestor de credenciales de tu editor).*
3. **Crear ramas de trabajo / `avance` / `produccion`:**
   ```bash
   git checkout -b avance
   git push -u origin avance
   ```
4. **Guardar avances y actualizar cambios del equipo:**
   ```bash
   git pull origin main
   git add .
   git commit -m "Descripción clara del avance"
   git push
   ```
5. **Entregar en `main`:**
   ```bash
   git checkout main
   git pull origin main
   git merge avance
   git push origin main
   ```
