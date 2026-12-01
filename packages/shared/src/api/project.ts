import { z } from 'zod'

import { projectName, projectResource } from '#shared/contract/project'

/* MARK: params */

const projectParams = z.object({
    projectId: z.uuid(),
})

/* MARK: request */

const createProjectRequest = z.object({
    name: projectName,
})

const renameProjectRequest = createProjectRequest

const deleteProjectRequest = z.object({
    tasks: z.enum(['keep', 'delete']),
})

/* MARK: response */

const getProjectsResponse = z.object({
    items: z.array(projectResource),
})

const createProjectResponse = projectResource

const renameProjectResponse = projectResource

const deleteProjectResponse = z.object({
    id: z.uuid(),
    taskIds: z.array(z.uuid()),
    deletedImageCount: z.number().int().nonnegative(),
})

/* MARK: catalog */

export const projectApi = {
    createProjectRequest,
    createProjectResponse,
    deleteProjectRequest,
    deleteProjectResponse,
    getProjectsResponse,
    projectParams,
    renameProjectRequest,
    renameProjectResponse,
} as const

/* MARK: inferred types */

export type { ProjectResource } from '#shared/contract/project'
export type ProjectParams = z.output<typeof projectParams>
export type CreateProjectRequest = z.output<typeof createProjectRequest>
export type RenameProjectRequest = z.output<typeof renameProjectRequest>
export type DeleteProjectRequest = z.output<typeof deleteProjectRequest>
export type GetProjectsResponse = z.output<typeof getProjectsResponse>
export type CreateProjectResponse = z.output<typeof createProjectResponse>
export type RenameProjectResponse = z.output<typeof renameProjectResponse>
export type DeleteProjectResponse = z.output<typeof deleteProjectResponse>
