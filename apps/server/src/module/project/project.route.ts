import { toUUID } from '@silent-pix/db'
import { appApi, projectApi } from '@silent-pix/shared'
import { Elysia } from 'elysia'

import { databaseMiddleware } from '#/middleware/database'
import { eventMiddleware } from '#/middleware/event'
import { projectService } from '#/module/project/project.service'

const failures = {
    PROJECT_NAME_TAKEN: { status: 409, message: 'A project with this name already exists.' },
    PROJECT_NOT_FOUND: { status: 404, message: 'Project not found.' },
    TASK_ACTIVE: { status: 409, message: 'Tasks in this project are still generating.' },
} as const

function toError(code: keyof typeof failures) {
    return { error: { code, message: failures[code].message } }
}

export const projectRoutes = new Elysia({ name: 'project-routes', prefix: '/project' })
    .use(databaseMiddleware)
    .use(eventMiddleware)
    .get(
        '/',
        async ({ databaseClient }) => ({
            items: await projectService.list(databaseClient.database),
        }),
        {
            response: {
                200: projectApi.getProjectsResponse,
                422: appApi.errorResponse,
                500: appApi.errorResponse,
            },
        },
    )
    .post(
        '/',
        async ({ body, databaseClient, headers, publishEvent, status }) => {
            const result = await projectService.create(databaseClient.database, body)
            if (!result.ok) return status(failures[result.error].status, toError(result.error))
            if (!result.data) throw new Error('Created project could not be loaded.')

            publishEvent('project.changed', { project: result.data }, { excludeClientId: headers['client-id'] })
            return status(201, result.data)
        },
        {
            body: projectApi.createProjectRequest,
            headers: appApi.clientHeaders,
            response: {
                201: projectApi.createProjectResponse,
                409: appApi.errorResponse,
                422: appApi.errorResponse,
                500: appApi.errorResponse,
            },
        },
    )
    .patch(
        '/:projectId',
        async ({ body, databaseClient, headers, params, publishEvent, status }) => {
            const result = await projectService.rename(databaseClient.database, toUUID(params.projectId, 'projectId'), body)
            if (!result.ok) return status(failures[result.error].status, toError(result.error))
            if (!result.data) throw new Error('Renamed project could not be loaded.')

            publishEvent('project.changed', { project: result.data }, { excludeClientId: headers['client-id'] })
            return result.data
        },
        {
            params: projectApi.projectParams,
            body: projectApi.renameProjectRequest,
            headers: appApi.clientHeaders,
            response: {
                200: projectApi.renameProjectResponse,
                404: appApi.errorResponse,
                409: appApi.errorResponse,
                422: appApi.errorResponse,
                500: appApi.errorResponse,
            },
        },
    )
    .delete(
        '/:projectId',
        async ({ body, databaseClient, headers, params, publishEvent, status }) => {
            const result = await projectService.remove(databaseClient.database, toUUID(params.projectId, 'projectId'), body)
            if (!result.ok) return status(failures[result.error].status, toError(result.error))

            const exclude = { excludeClientId: headers['client-id'] }
            if (result.data.taskIds.length > 0) publishEvent('task.removed', { taskIds: result.data.taskIds }, exclude)
            publishEvent('project.removed', { projectId: result.data.id }, exclude)
            return result.data
        },
        {
            params: projectApi.projectParams,
            body: projectApi.deleteProjectRequest,
            headers: appApi.clientHeaders,
            response: {
                200: projectApi.deleteProjectResponse,
                404: appApi.errorResponse,
                409: appApi.errorResponse,
                422: appApi.errorResponse,
                500: appApi.errorResponse,
                503: appApi.errorResponse,
            },
        },
    )
