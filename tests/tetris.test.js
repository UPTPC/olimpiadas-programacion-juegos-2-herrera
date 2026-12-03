import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COLS,
  ROWS,
  clearCompletedLines,
  computeLineScore,
  createBoard,
  getGhostY,
  hasCollision,
  lockPiece,
  rotateMatrixCW,
  tryRotatePiece
} from '../src/games/tetris/logic.js';

test('rotateMatrixCW rota matriz 3x3 en sentido horario', () => {
  const t = [
    [0, 1, 0],
    [1, 1, 1],
    [0, 0, 0]
  ];
  const r = rotateMatrixCW(t);
  assert.deepEqual(r, [
    [0, 1, 0],
    [0, 1, 1],
    [0, 1, 0]
  ]);
});

test('tryRotatePiece aplica wall-kick cerca del borde izquierdo', () => {
  const board = createBoard();
  const piece = {
    type: 'I',
    color: 0x00f0ff,
    matrix: [
      [0, 1, 0, 0],
      [0, 1, 0, 0],
      [0, 1, 0, 0],
      [0, 1, 0, 0]
    ],
    x: -1,
    y: 4
  };
  const ok = tryRotatePiece(board, piece);
  assert.equal(ok, true);
  assert.equal(hasCollision(board, piece), false);
});

test('clearCompletedLines elimina filas llenas, compacta arriba y calcula Tetris', () => {
  const board = createBoard();
  board[ROWS - 1] = Array(COLS).fill(0x00f0ff);
  board[ROWS - 2] = Array(COLS).fill(0xff00aa);
  board[ROWS - 3][0] = 0xffdd00;

  const cleared = clearCompletedLines(board);
  assert.deepEqual(cleared, [ROWS - 2, ROWS - 1]);
  assert.equal(board[ROWS - 1][0], 0xffdd00);
  assert.equal(computeLineScore(4, 1, 1), 800);
  assert.equal(computeLineScore(2, 2, 2), 700);
});

test('getGhostY calcula la fila máxima libre antes de colisionar', () => {
  const board = createBoard();
  board[ROWS - 1][4] = 0x00f0ff;
  const piece = {
    type: 'O',
    color: 0xffdd00,
    matrix: [
      [1, 1],
      [1, 1]
    ],
    x: 4,
    y: 0
  };
  assert.equal(getGhostY(board, piece), ROWS - 3);
  piece.y = getGhostY(board, piece);
  lockPiece(board, piece);
  assert.equal(board[ROWS - 2][4], 0xffdd00);
});
