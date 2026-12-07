import { z } from 'zod'

export const GameFormat = z.enum(['futsal', 'society', 'campo'])
export type GameFormat = z.infer<typeof GameFormat>
