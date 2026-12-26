import { z } from 'zod'
import { CODE_LENGTH, LETTERS, REACTIONS, type OnlineMove, type ToServer } from '../src/core/online'
import type { Limit, Square } from '../src/core/types'

/* The shape of everything that may arrive. Unknown fields are refused, so nothing passes unseen. */
const side = z.enum(['w', 'b']), nothing = z.strictObject({})
const square = z.string().regex(/^[a-h][1-8]$/).transform((s) => s as Square)
const code = z.string().regex(new RegExp(`^[${LETTERS}]{${CODE_LENGTH}}$`)), key = z.string().regex(/^[A-Za-z0-9_-]{22}$/)
const limit: z.ZodType<Limit> = z.strictObject({ minutes: z.int().min(1).max(180), add: z.int().min(0).max(60) })
const move: z.ZodType<OnlineMove> = z.strictObject({
  v: z.literal(1), gameId: z.string().max(40), ply: z.int().min(0).max(20_000), by: side, from: square, to: square,
  promotion: z.enum(['q', 'r', 'b', 'n']).optional(),
})

export const MESSAGES = {
  create: z.strictObject({ limit: limit.nullable(), side: z.enum(['w', 'b', 'any']) }),
  look: z.strictObject({ code }),
  join: z.strictObject({ code, key }),
  return: z.strictObject({ code, key }),
  move,
  react: z.strictObject({ say: z.enum(REACTIONS) }),
  resign: nothing, draw: nothing, decline: nothing, rematch: nothing, finish: nothing, leave: nothing,
} satisfies Record<keyof ToServer, z.ZodType>
