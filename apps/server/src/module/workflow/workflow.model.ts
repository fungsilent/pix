import { config } from '@pix/shared'

import type { WorkflowRevisionSelect, WorkflowSelect } from '@pix/db'
import type { ConfigSchema, GeneratorField, WorkflowApi } from '@pix/shared'

export type WorkflowRow = WorkflowSelect & Pick<WorkflowRevisionSelect, 'graph' | 'configSchema'>

export type WorkflowModel = Omit<WorkflowRow, 'createdAt' | 'updatedAt' | 'archivedAt'> & {
    createdAt: Date
    updatedAt: Date
    archivedAt: Date | null
}

// Cast
export function castWorkflowModel(workflow: WorkflowRow): WorkflowModel {
    return {
        ...workflow,
        createdAt: new Date(workflow.createdAt),
        updatedAt: new Date(workflow.updatedAt),
        archivedAt: workflow.archivedAt === null ? null : new Date(workflow.archivedAt),
    }
}

export function toWorkflowSummary(workflow: WorkflowModel): WorkflowApi.WorkflowSummary {
    return {
        id: workflow.id,
        name: workflow.name,
        revision: workflow.revision,
        archivedAt: workflow.archivedAt?.toISOString() ?? null,
        fields: toWorkflowFields(workflow.configSchema),
    }
}

export function toWorkflowFields(configSchema: ConfigSchema): GeneratorField[] {
    return config.generatorFields.filter(field => configSchema[field])
}
