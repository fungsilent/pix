import { getApiClient, unwrap } from '#/lib/api-client'

import type { ProjectApi, TaskApi } from '@silent-pix/shared'

export type Project = ProjectApi.ProjectResource

export const projectApi = {
    async list(): Promise<Project[]> {
        return (await unwrap(getApiClient().api.project.get())).items
    },

    create(request: ProjectApi.CreateProjectRequest): Promise<ProjectApi.CreateProjectResponse> {
        return unwrap(getApiClient().api.project.post(request, {}))
    },

    rename(request: ProjectApi.ProjectParams & ProjectApi.RenameProjectRequest): Promise<ProjectApi.RenameProjectResponse> {
        return unwrap(getApiClient().api.project({ projectId: request.projectId }).patch({ name: request.name }, {}))
    },

    remove(request: ProjectApi.ProjectParams & ProjectApi.DeleteProjectRequest): Promise<ProjectApi.DeleteProjectResponse> {
        return unwrap(getApiClient().api.project({ projectId: request.projectId }).delete({ tasks: request.tasks }, {}))
    },

    moveTasks(request: TaskApi.MoveTasksRequest): Promise<TaskApi.MoveTasksResponse> {
        return unwrap(getApiClient().api.task.project.patch(request, {}))
    },
}
