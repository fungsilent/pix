import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { comfy, config } from '@pix/shared'
import { and, eq } from 'drizzle-orm'

import { createDatabaseClient } from '#/client'
import { loadConfig } from '#/config'
import { workflowRevisions, workflows } from '#/schema/schema.export'
import { assertUUID } from '#/uuid'

import type { Comfy, ConfigSchema } from '@pix/shared'
import type { UUID } from '#/uuid'

const dbConfig = loadConfig()
const seedRoot = resolve(dbConfig.packageRoot, 'seed', 'workflows')

type WorkflowSeed = {
    id: UUID
    name: string
    graph: Comfy.Graph
    configSchema: ConfigSchema
}

function readJson(path: string): unknown {
    return JSON.parse(readFileSync(path, 'utf8')) as unknown
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readWorkflow(directoryName: string): WorkflowSeed {
    const directory = resolve(seedRoot, directoryName)
    const metadata = readJson(resolve(directory, 'metadata.json'))
    const graph = readJson(resolve(directory, 'graph.json'))
    const rawConfigSchema = readJson(resolve(directory, 'config-schema.json'))

    if (!isRecord(metadata) || typeof metadata.id !== 'string' || typeof metadata.name !== 'string') {
        throw new Error(`Invalid workflow metadata: ${directory}`)
    }

    assertUUID(metadata.id, `${directory}/metadata.json.id`)

    const parsedGraph = comfy.parseApiGraph(graph)

    if (!parsedGraph.ok) {
        throw new Error(`Workflow graph is not a ComfyUI API graph (${parsedGraph.reason}): ${directory}/graph.json`)
    }

    if (!isRecord(rawConfigSchema)) {
        throw new Error(`Config schema must be an object: ${directory}/config-schema.json`)
    }

    const configSchema: ConfigSchema = {}

    for (const [key, mapping] of Object.entries(rawConfigSchema)) {
        if (!config.isGeneratorField(key)) {
            throw new Error(`Unknown config field: ${directory}/config-schema.json.${key}`)
        }

        if (!isRecord(mapping) || typeof mapping.nodeId !== 'string' || typeof mapping.input !== 'string') {
            throw new Error(`Invalid config mapping: ${directory}/config-schema.json.${key}`)
        }

        configSchema[key] = {
            nodeId: mapping.nodeId,
            input: mapping.input,
        }
    }

    return {
        id: metadata.id,
        name: metadata.name,
        graph: parsedGraph.graph,
        configSchema,
    }
}

const databaseClient = await createDatabaseClient()

try {
    const workflowDirectories = readdirSync(seedRoot, { withFileTypes: true })
        .filter(entry => entry.isDirectory())
        .map(entry => entry.name)
        .sort()
    const workflowsToSeed = workflowDirectories.map(readWorkflow)
    const now = Date.now()

    await databaseClient.database.transaction(async transaction => {
        for (const workflow of workflowsToSeed) {
            const existing = await transaction
                .select({
                    graph: workflowRevisions.graph,
                    configSchema: workflowRevisions.configSchema,
                    revision: workflows.revision,
                })
                .from(workflows)
                .innerJoin(workflowRevisions, and(
                    eq(workflowRevisions.workflowId, workflows.id),
                    eq(workflowRevisions.revision, workflows.revision),
                ))
                .where(eq(workflows.id, workflow.id))
                .get()

            const revision = existing
                ? existing.revision + (comfy.sameWorkflowDefinition(existing, workflow) ? 0 : 1)
                : 1

            await transaction.insert(workflows).values({
                id: workflow.id,
                name: workflow.name,
                revision,
                createdAt: now,
                updatedAt: now,
            }).onConflictDoUpdate({
                target: workflows.id,
                set: {
                    name: workflow.name,
                    revision,
                    updatedAt: now,
                },
            }).run()

            await transaction
                .insert(workflowRevisions)
                .values({
                    workflowId: workflow.id,
                    revision,
                    graph: workflow.graph,
                    configSchema: workflow.configSchema,
                    createdAt: now,
                })
                .onConflictDoNothing()
                .run()

            console.log(
                existing
                    ? `Updated workflow ${workflow.name} (${workflow.id}).`
                    : `Seeded workflow ${workflow.name} (${workflow.id}).`,
            )
        }
    })
} finally {
    databaseClient.close()
}
