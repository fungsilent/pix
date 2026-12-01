import { useMutation, useQuery, useQueryClient } from '@tanstack/solid-query'
import { createMemo, createSignal, onCleanup } from 'solid-js'

import { projectApi } from '#/data/project/project.api'
import { projectKeys } from '#/data/project/project.key'
import { taskKeys } from '#/data/task/task.key'

import type { TaskApi } from '@silent-pix/shared'
import type { InfiniteData } from '@tanstack/solid-query'
import type { Project, ProjectMembership } from '#/data/project/project.api'
import type { Accessor } from 'solid-js'

export function useProjectListQuery() {
    return useQuery(() => ({
        queryKey: projectKeys.list(),
        queryFn: () => projectApi.list(),
    }))
}

export function useProjectMembershipQuery() {
    return useQuery(() => ({
        queryKey: projectKeys.membership(),
        queryFn: () => projectApi.membership(),
    }))
}

export function useCreateProjectMutation() {
    const queryClient = useQueryClient()

    return useMutation(() => ({
        mutationFn: (request: { name: string }) => projectApi.create(request),
        onSuccess: project => {
            queryClient.setQueryData<Project[]>(projectKeys.list(), list => list && [...list, project])
        },
    }))
}

export function useRenameProjectMutation() {
    const queryClient = useQueryClient()

    return useMutation(() => ({
        mutationFn: (request: { id: string, name: string }) => projectApi.rename(request),
        onSuccess: project => {
            queryClient.setQueryData<Project[]>(projectKeys.list(), list => list?.map(item => item.id === project.id ? project : item))
        },
    }))
}

export function useDeleteProjectMutation() {
    const queryClient = useQueryClient()

    return useMutation(() => ({
        mutationFn: (request: { id: string, tasks: 'keep' | 'delete' }) => projectApi.remove(request),
        onSuccess: () => queryClient.invalidateQueries({ queryKey: projectKeys.all }),
    }))
}

export function useMoveTasksMutation() {
    const queryClient = useQueryClient()

    return useMutation(() => ({
        mutationFn: (request: { taskIds: string[], projectId: string | null }) => projectApi.moveTasks(request),
        onSuccess: () => queryClient.invalidateQueries({ queryKey: projectKeys.all }),
    }))
}

export function useProjectActiveCount(projectId: Accessor<string>) {
    const queryClient = useQueryClient()
    const [version, setVersion] = createSignal(0)
    onCleanup(queryClient.getQueryCache().subscribe(() => setVersion(value => value + 1)))

    return createMemo(() => {
        version()
        const membership = queryClient.getQueryData<ProjectMembership>(projectKeys.membership()) ?? {}
        const active = new Set<string>()
        for (const [, data] of queryClient.getQueriesData<InfiniteData<TaskApi.GetTasksResponse>>({ queryKey: taskKeys.feeds() })) {
            data?.pages.forEach(page => page.items.forEach(task => {
                if (membership[task.id] === projectId() && (task.status === 'queued' || task.status === 'running')) active.add(task.id)
            }))
        }
        return active.size
    })
}
