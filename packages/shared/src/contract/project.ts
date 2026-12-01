import { z } from 'zod'

/* MARK: values */

export const projectName = z.string().trim().min(1).max(80)

export const projectScope = z.union([z.literal('unsorted'), z.uuid()])

/* MARK: resources */

export const projectResource = z.object({
    id: z.uuid(),
    name: z.string(),
    taskCount: z.number().int().nonnegative(),
    activeTaskCount: z.number().int().nonnegative(),
    createdAt: z.iso.datetime(),
    lastUsedAt: z.iso.datetime(),
})

/* MARK: inferred types */

export type ProjectResource = z.output<typeof projectResource>
