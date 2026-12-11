import { z } from 'zod'

import { generatorField } from '#shared/contract/workflow/config'

/* MARK: values */

export const workflowName = z.string().trim().min(1).max(120)

/* MARK: resources */

export const workflowSummary = z.object({
    id: z.uuid(),
    name: workflowName,
    revision: z.number().int().positive(),
    /* NOTE: null = 使用中 */
    archivedAt: z.iso.datetime().nullable(),
    /* NOTE: 有 mapping 的欄位，由 configSchema 推出 */
    fields: z.array(generatorField),
})

/* MARK: inferred types */

export type WorkflowSummary = z.output<typeof workflowSummary>
