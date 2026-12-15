# Especificaciones Técnicas de Juegos (Token-Saving Spec)

Resumen compacto de reglas, dimensiones de escena y controles para cada juego en `src/games/<id>/`.

## 1. Culebrita (`snake`)
- **Canvas:** 600×600 (grid 20×20, celda 30px).
- **Lógica (`logic.js`):** Cola de dirección para evitar giros 180°. Paso fijo por acumulador (`dt`), velocidad base 140ms (acelera -8ms cada 5 comidas, mínimo 58ms).
- **Juice:** Comida con pulso neón, partículas cian/amarillas, cámara lenta 300ms + screen shake al chocar.
- **Controles:** Flechas / WASD / swipe / D-pad táctil.
- **Clave récord:** `arcade_snake_highscore`.

## 2. Tetris (`tetris`)
- **Canvas:** 520×640 (tablero 10×20, celda 28px + panel lateral `SIGUIENTE`, nivel y líneas).
- **Lógica (`logic.js`):** Matriz 2D `[20][10]`, 7 tetrominós con rotación matricial + wall-kick básico. Puntuación clásica escalada por líneas (100/300/500/800 × nivel) + bonus de combo y caída rápida.
- **Juice:** Ghost piece translúcida, flash en fila eliminada, partículas en líneas completas, screen shake extra en Tetris (4 líneas).
- **Controles:** ←/→ mover, ↑/X/W rotar, ↓ caída suave, Espacio caída instantánea + botones táctiles.
- **Clave récord:** `arcade_tetris_highscore`.

## 3. Avión (`plane`)
- **Canvas:** 480×680 con `Phaser.Physics.Arcade`.
- **Mecánica:** Scroll estelar parallax procedural, disparo automático o con Espacio, pooling de balas/enemigos (`Phaser.Physics.Arcade.Group`), oleadas progresivas (cazas, zigzag, tanques).
- **Power-ups:** `triple` (3 balas en abanico), `laser` (rayo rápido perforante), `shield` (escudo absorbente).
- **Juice:** Partículas al destruir naves, flash de daño, screen shake, 3 vidas.
- **Controles:** Flechas / WASD / puntero o drag táctil + Espacio (o auto-fuego).
- **Clave récord:** `arcade_plane_highscore`.

## 4. Carro (`car`)
- **Canvas:** 480×680, carretera de 3 carriles con líneas animadas por velocidad progresiva.
- **Mecánica:** Cambio de carril suavizado (lerp/tween), turbo (`↑`) con llama de escape y puntuación acelerada, freno táctico (`↓`), tráfico enemigo con velocidades variables y monedas coleccionables.
- **Adictivo:** Detección **Near Miss** (pasar muy cerca sin chocar) otorga +25 pts, popup `"¡ROCE +25!"` y sonido propio.
- **Controles:** ←/→ cambiar carril, ↑ turbo, ↓ freno, A/D/W/S, swipe o D-pad táctil.
- **Clave récord:** `arcade_car_highscore`.

## 5. Laberinto (`maze`)
- **Canvas:** 560×620 (grid 19×21, celda 28px).
- **Propiedad Intelectual:** Título **"Laberinto"**, protagonista circular cian con ojos animados mirando hacia la dirección de movimiento; enemigos geométricos propios.
- **Lógica (`logic.js`):** Movimiento alineado al grid con cola de dirección y túnel lateral. Puntos normales (+10), píldoras de poder (+50, activan estado `frightened` 7s donde los perseguidores se vuelven vulnerables y comestibles por +200/+400/+800).
- **Controles:** Flechas / WASD / swipe / D-pad táctil.
- **Clave récord:** `arcade_maze_highscore`.

## 6. Reflejos (`reflex`)
- **Canvas:** 600×520.
- **Mecánica:** Spawns aleatorios de objetivos (`Circle` / `Rectangle` neón, ocasionalmente objetivo dorado bonus). Cada objetivo aparece con tween de escala y se encoge antes de expirar. Fallar o dejar expirar resta 1 vida (3 vidas totales).
- **Adictivo:** Racha/combo multiplicador, intervalo entre spawns decreciente hasta ritmo frenético.
- **Controles:** Clic de ratón, tap táctil directo o retícula neón dirigida con ↑/↓/←/→ + Espacio/Enter.
- **Clave récord:** `arcade_reflex_highscore`.

## 7. Rompebloques (`breakout`)
- **Canvas:** 560×640.
- **Mecánica:** Muros procedurales de bloques (`normal`, `armor`, `crystal`, `bomb` en cadena), sub-pasos de física determinista, multi-bola, expansor de paleta, bola de plasma perforante y cañones láser.
- **Controles:** ←/→ mover paleta, ↑ lanzar / Pulso Neón de potencia, ↓ Imán para capturar bola y atraer cápsulas, o ratón/touch.
- **Clave récord:** `arcade_breakout_highscore`.

## 8. Cruce Neón (`cross`)
- **Canvas:** 520×600 (13 columnas, desplazamiento infinito por sectores).
- **Mecánica:** Salto en cuadrícula entre zonas seguras, autopistas cibernéticas con tráfico envolvente y ríos de plasma con plataformas flotantes móviles. Incluye fragmentos de datos (+35) y escudo protector.
- **Controles:** Flechas ↑/↓/←/→, WASD, swipe o D-pad táctil.
- **Clave récord:** `arcade_cross_highscore`.

## 9. Hockey Neón (`hockey`)
- **Canvas:** 480×680.
- **Mecánica:** Air hockey futurista contra IA adaptativa por rondas (primero a 3 goles por ronda, 5 vidas de torneo). Disco con estela de color reactiva a la velocidad y orbes centrales (`Paleta XL`, `Barrera Láser`, `Golpe Turbo`).
- **Controles:** Flechas ↑/↓/←/→ para moverse libremente por tu mitad de pista, Espacio para impulso/remate, drag con ratón/touch o D-pad.
- **Clave récord:** `arcade_hockey_highscore`.
