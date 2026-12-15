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
  },
  {
    id: 'breakout',
    title: 'Rompebloques',
    icon: '💠',
    tag: 'Fase 4 • Arcade',
    description: 'Destruye muros de bloques neón con bolas de energía, bombas en cadena y pulso magnético.',
    controlsHint: '← → paleta • ↑ pulso/lanzar • ↓ imán',
    touchMode: 'breakout',
    accent: '#00ff88',
    load: () => import('./breakout/index.js')
  },
  {
    id: 'cross',
    title: 'Cruce Neón',
    icon: '🛸',
    tag: 'Fase 4 • Supervivencia',
    description: 'Cruza autopistas cibernéticas y ríos de plasma saltando sobre plataformas móviles.',
    controlsHint: '↑ ↓ ← → mover / WASD / Swipe',
    touchMode: 'dpad',
    accent: '#ffdd00',
    load: () => import('./cross/index.js')
  },
  {
    id: 'hockey',
    title: 'Hockey Neón',
    icon: '🏒',
    tag: 'Fase 4 • Deportes',
    description: 'Duelo de air hockey futurista con estelas láser, orbes turbo y rivales IA progresivos.',
    controlsHint: '↑ ↓ ← → mover • Espacio turbo • Touch',
    touchMode: 'dpad',
    accent: '#ff00aa',
    load: () => import('./hockey/index.js')
  }
];
