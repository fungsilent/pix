import { z } from 'zod'

import { projectResource } from '#shared/contract/project'

/* MARK: event */

export const changed = z.object({
    type: z.literal('project.changed'),
    project: projectResource,
})

export const removed = z.object({
    type: z.literal('project.removed'),
    projectId: z.uuid(),
})

/* MARK: inferred types */

export type Changed = z.output<typeof changed>
export type Removed = z.output<typeof removed>
