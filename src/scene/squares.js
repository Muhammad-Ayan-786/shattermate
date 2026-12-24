/* Square names to places on the board: a1 is at the front left as White sits. */
export const toPlace = (square) => ({ x: square.charCodeAt(0) - 100.5, z: 4.5 - square[1] })
export const toSquare = (x, z) => {
  const file = Math.floor(x + 4), rank = Math.floor(4 - z) + 1
  return file >= 0 && file < 8 && rank >= 1 && rank <= 8 ? 'abcdefgh'[file] + rank : null
}
