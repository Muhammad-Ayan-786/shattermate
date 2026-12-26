import { it } from 'vitest'
import { playRandom } from './play'

it('3 random games at the same time, each to its end', () => playRandom(0, 3), 60_000)
