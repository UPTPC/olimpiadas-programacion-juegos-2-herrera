/**
 * @file Lógica pura de Tetris sobre matriz 10×20 (rotación, colisión, líneas y combos).
 */

export const COLS = 10;
export const ROWS = 20;

export const TETROMINOS = Object.freeze({
  I: {
    color: 0x00f0ff,
    matrix: [
      [0, 0, 0, 0],
      [1, 1, 1, 1],
      [0, 0, 0, 0],
      [0, 0, 0, 0]
    ]
  },
  O: {
    color: 0xffdd00,
    matrix: [
      [1, 1],
      [1, 1]
    ]
  },
  T: {
    color: 0xff00aa,
    matrix: [
      [0, 1, 0],
      [1, 1, 1],
      [0, 0, 0]
    ]
  },
  S: {
    color: 0x00ff88,
    matrix: [
      [0, 1, 1],
      [1, 1, 0],
      [0, 0, 0]
    ]
  },
  Z: {
    color: 0xff3b5c,
    matrix: [
      [1, 1, 0],
      [0, 1, 1],
      [0, 0, 0]
    ]
  },
  J: {
    color: 0x3b82f6,
    matrix: [
      [1, 0, 0],
      [1, 1, 1],
      [0, 0, 0]
    ]
  },
  L: {
    color: 0xff9f1c,
    matrix: [
      [0, 0, 1],
      [1, 1, 1],
      [0, 0, 0]
    ]
  }
});

const PIECE_KEYS = Object.keys(TETROMINOS);
const LINE_POINTS = [0, 100, 300, 500, 800];

/** Crea una matriz vacía de `rows × cols` inicializada en 0. */
export function createBoard(cols = COLS, rows = ROWS) {
  return Array.from({ length: rows }, () => Array(cols).fill(0));
}

/** Rota una matriz cuadrada 90 grados en sentido horario. */
export function rotateMatrixCW(matrix) {
  const n = matrix.length;
  const out = Array.from({ length: n }, () => Array(n).fill(0));
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      out[x][n - 1 - y] = matrix[y][x];
    }
  }
  return out;
}

/** Genera un tetrominó aleatorio centrado en la parte superior del tablero. */
export function createRandomPiece(rng = Math.random) {
  const type = PIECE_KEYS[Math.floor(rng() * PIECE_KEYS.length) % PIECE_KEYS.length];
  const def = TETROMINOS[type];
  const matrix = def.matrix.map((row) => [...row]);
  return {
    type,
    color: def.color,
    matrix,
    x: Math.floor((COLS - matrix[0].length) / 2),
    y: 0
  };
}

/** Verifica si un tetrominó colisiona con límites o bloques consolidados. */
export function hasCollision(board, piece, offsetX = 0, offsetY = 0, testMatrix = piece.matrix) {
  for (let y = 0; y < testMatrix.length; y++) {
    for (let x = 0; x < testMatrix[y].length; x++) {
      if (!testMatrix[y][x]) continue;
      const bx = piece.x + x + offsetX;
      const by = piece.y + y + offsetY;
      if (bx < 0 || bx >= COLS || by >= ROWS) return true;
      if (by >= 0 && board[by][bx] !== 0) return true;
    }
  }
  return false;
}

/** Intenta desplazar la pieza actual `(dx, dy)` celdas si no hay colisión. */
export function tryMovePiece(board, piece, dx, dy) {
  if (hasCollision(board, piece, dx, dy)) return false;
  piece.x += dx;
  piece.y += dy;
  return true;
}

/** Rota la pieza en sentido horario aplicando wall-kick horizontal básico. */
export function tryRotatePiece(board, piece) {
  if (piece.type === 'O') return false;
  const rotated = rotateMatrixCW(piece.matrix);
  const kicks = [0, -1, 1, -2, 2];
  for (const kickX of kicks) {
    if (!hasCollision(board, piece, kickX, 0, rotated)) {
      piece.matrix = rotated;
      piece.x += kickX;
      return true;
    }
  }
  return false;
}

/** Calcula la fila máxima libre donde caerá la pieza fantasma. */
export function getGhostY(board, piece) {
  let drop = 0;
  while (!hasCollision(board, piece, 0, drop + 1)) {
    drop += 1;
  }
  return piece.y + drop;
}

/** Fija los bloques de la pieza actual dentro del tablero consolidado. */
export function lockPiece(board, piece) {
  for (let y = 0; y < piece.matrix.length; y++) {
    for (let x = 0; x < piece.matrix[y].length; x++) {
      if (!piece.matrix[y][x]) continue;
      const bx = piece.x + x;
      const by = piece.y + y;
      if (by >= 0 && by < ROWS && bx >= 0 && bx < COLS) {
        board[by][bx] = piece.color;
      }
    }
  }
}

/** Elimina filas completas, compacta el tablero hacia abajo y devuelve sus índices. */
export function clearCompletedLines(board) {
  const clearedRows = [];
  const nextRows = [];

  for (let y = 0; y < board.length; y++) {
    if (board[y].every((cell) => cell !== 0)) {
      clearedRows.push(y);
    } else {
      nextRows.push(board[y]);
    }
  }

  while (nextRows.length < ROWS) {
    nextRows.unshift(Array(COLS).fill(0));
  }

  for (let y = 0; y < ROWS; y++) {
    board[y] = nextRows[y];
  }

  return clearedRows;
}

/** Calcula puntos de limpieza de líneas escalados por nivel y racha combo. */
export function computeLineScore(linesCleared, level, combo) {
  if (linesCleared <= 0) return 0;
  const base = LINE_POINTS[Math.min(4, linesCleared)] * level;
  const comboBonus = combo > 1 ? (combo - 1) * 50 * level : 0;
  return base + comboBonus;
}

/** Determina el intervalo de caída automática (ms) según el nivel actual. */
export function computeFallInterval(level) {
  return Math.max(95, 720 - (level - 1) * 55);
}
