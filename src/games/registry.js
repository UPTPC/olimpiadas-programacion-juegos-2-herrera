/**
 * @file Catálogo central de juegos del Arcade Kit con carga dinámica (code-splitting).
 */

export const GAMES_CATALOG = [
  {
    id: 'snake',
    title: 'Culebrita',
    icon: '🐍',
    tag: 'Fase 1 • Clásico',
    description: 'Crece en el tablero sin chocar con los muros ni contigo mismo. Acelera cada 5 bocados.',
    controlsHint: 'Flechas / WASD / Swipe',
    touchMode: 'dpad',
    accent: '#00f0ff',
    load: () => import('./snake/index.js')
  },
  {
    id: 'tetris',
    title: 'Tetris',
    icon: '🧱',
    tag: 'Fase 1 • Puzzle',
    description: 'Encaja tetrominós en la matriz 10×20, encadena combos y limpia 4 líneas con efecto Tetris.',
    controlsHint: '← → mover • ↑ rotar • ↓/Espacio caer',
    touchMode: 'tetris',
    accent: '#ff00aa',
    load: () => import('./tetris/index.js')
  },
  {
    id: 'plane',
    title: 'Avión',
    icon: '🚀',
    tag: 'Fase 2 • Shooter',
    description: 'Surca el espacio, recoge disparos triples o láser y sobrevive a oleadas crecientes.',
    controlsHint: 'Flechas / Mouse / Touch • Espacio dispara',
    touchMode: 'shooter',
    accent: '#00f0ff',
    load: () => import('./plane/index.js')
  },
  {
    id: 'car',
    title: 'Carro',
    icon: '🏎️',
    tag: 'Fase 2 • Carreras',
    description: 'Cambia entre 3 carriles a toda velocidad, activa turbo o freno, recoge monedas y logra near miss.',
    controlsHint: '← → carril • ↑ turbo • ↓ freno',
    touchMode: 'dpad',
    accent: '#ffdd00',
    load: () => import('./car/index.js')
  },
  {
    id: 'maze',
    title: 'Laberinto',
    icon: '🔵',
    tag: 'Fase 3 • Laberinto',
    description: 'Recoge todos los orbes esquivando perseguidores e invierte las tornas con píldoras de poder.',
    controlsHint: 'Flechas / WASD / Swipe',
    touchMode: 'dpad',
    accent: '#00f0ff',
    load: () => import('./maze/index.js')
  },
  {
    id: 'reflex',
    title: 'Reflejos',
    icon: '⚡',
    tag: 'Fase 3 • Reacción',
    description: 'Haz clic o usa la retícula láser sobre formas neón antes de que expiren. ¡3 vidas y combos!',
    controlsHint: 'Clic / Tap o ↑ ↓ ← → + Espacio',
    touchMode: 'shooter',
    accent: '#ff00aa',
    load: () => import('./reflex/index.js')
  }
];
