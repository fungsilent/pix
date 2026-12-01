import { z } from 'zod'

/* MARK: request */

export const moveTasksRequest = z.object({
    taskIds: z.array(z.uuid())
        .min(1)
        .max(200)
        .refine(ids => new Set(ids).size === ids.length, 'Task ids must be unique.'),
    projectId: z.uuid().nullable(),
})

/* MARK: response */

export const moveTasksResponse = z.object({
    taskIds: z.array(z.uuid()),
    projectId: z.uuid().nullable(),
})

/* MARK: inferred types */

export type MoveTasksRequest = z.output<typeof moveTasksRequest>
export type MoveTasksResponse = z.output<typeof moveTasksResponse>
