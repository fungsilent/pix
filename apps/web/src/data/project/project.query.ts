import { useMutation, useQuery, useQueryClient } from '@tanstack/solid-query'

import { projectApi } from '#/data/project/project.api'
import { handleProjectRemoved } from '#/data/project/project.event'
import { projectKeys } from '#/data/project/project.key'
import { applyTasksRemoved } from '#/data/task/task.event'
import { taskKeys } from '#/data/task/task.key'

import type { ProjectApi, TaskApi } from '@silent-pix/shared'
import type { Project } from '#/data/project/project.api'

export function useProjectListQuery() {
    return useQuery(() => ({
        queryKey: projectKeys.list(),
        queryFn: () => projectApi.list(),
    }))
}

export function useCreateProjectMutation() {
    const queryClient = useQueryClient()

    return useMutation(() => ({
        mutationFn: (request: ProjectApi.CreateProjectRequest) => projectApi.create(request),
        onSuccess: project => {
            queryClient.setQueryData<Project[]>(projectKeys.list(), list => list && [project, ...list.filter(item => item.id !== project.id)])
        },
    }))
}

export function useRenameProjectMutation() {
    const queryClient = useQueryClient()

    return useMutation(() => ({
        mutationFn: (request: ProjectApi.ProjectParams & ProjectApi.RenameProjectRequest) => projectApi.rename(request),
        onSuccess: project => {
            queryClient.setQueryData<Project[]>(projectKeys.list(), list => list?.map(item => item.id === project.id ? project : item))
        },
    }))
}

export function useDeleteProjectMutation() {
    const queryClient = useQueryClient()

    return useMutation(() => ({
        mutationFn: (request: ProjectApi.ProjectParams & ProjectApi.DeleteProjectRequest) => projectApi.remove(request),
        onSuccess: result => {
            if (result.taskIds.length > 0) applyTasksRemoved(queryClient, result.taskIds)
            handleProjectRemoved(queryClient, result.id)
        },
    }))
}

export function useMoveTasksMutation() {
    const queryClient = useQueryClient()

    return useMutation(() => ({
        mutationFn: (request: TaskApi.MoveTasksRequest) => projectApi.moveTasks(request),
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: projectKeys.all })
            void queryClient.invalidateQueries({ queryKey: taskKeys.feeds() })
            void queryClient.invalidateQueries({ queryKey: taskKeys.details() })
        },
    }))
}
