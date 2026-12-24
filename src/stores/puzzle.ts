import { create } from 'zustand'
import { persist } from 'zustand/middleware'

/* Which daily puzzles were solved without looking at the answer. */
type Solved = { last: number; row: number; solve: (day: number) => void }
export const useSolved = create<Solved>()(persist(
  (set) => ({ last: -1, row: 0, solve: (day) => set((s) => (s.last === day ? s : { last: day, row: s.last === day - 1 ? s.row + 1 : 1 })) }),
  { name: 'skygambit.puzzles', version: 1 },
))
