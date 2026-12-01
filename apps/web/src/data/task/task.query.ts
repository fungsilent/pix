import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/solid-query'
import { mergeProps } from 'solid-js'

import { refreshImageListCache } from '#/data/image/image.cache'
import { projectKeys } from '#/data/project/project.key'
import { useProjectMembershipQuery } from '#/data/project/project.query'
import { taskApi } from '#/data/task/task.api'
import {
    updateCreatedTaskCache,
    updateRenamedTaskCache,
    updateTaskFlagsCache,
} from '#/data/task/task.cache'
import { applyTasksRemoved } from '#/data/task/task.event'
import { taskKeys } from '#/data/task/task.key'

import type { TaskApi } from '@silent-pix/shared'
import type { InfiniteData } from '@tanstack/solid-query'
import type { ProjectMembership } from '#/data/project/project.api'
import type { Accessor } from 'solid-js'

export const samplerKeys = {
    all: ['samplers'] as const,
    list: () => [...samplerKeys.all, 'list'] as const,
}

export const loraKeys = {
    all: ['loras'] as const,
    list: () => [...loraKeys.all, 'list'] as const,
}

export type ProjectScope = 'all' | 'unsorted' | (string & {})

export type TaskFeedFilter = {
    search: string
    taskFlags: TaskApi.TaskFilterFlag[] | undefined
    project: ProjectScope
}

type TaskFeedData = InfiniteData<TaskApi.GetTasksResponse, string | undefined>

function inScope(membership: ProjectMembership | undefined, scope: ProjectScope, taskId: string) {
    if (scope === 'all') return true
    const projectId = membership?.[taskId]
    return scope === 'unsorted' ? projectId === undefined : projectId === scope
}

function scopeFeed<T extends { pages: TaskApi.GetTasksResponse[] }>(data: T, membership: ProjectMembership | undefined, scope: ProjectScope): T {
    if (scope === 'all') return data
    return { ...data, pages: data.pages.map(page => ({ ...page, items: page.items.filter(task => inScope(membership, scope, task.id)) })) }
}

function taskFeedRequest(filter: TaskFeedFilter): Omit<TaskApi.GetTasksQuery, 'cursor'> {
    const search = filter.search.trim()

    return {
        limit: 30,
        ...(filter.taskFlags ? { taskFlags: filter.taskFlags } : {}),
        ...(search ? { search } : {}),
    }
}

export function useTaskFeedQuery(filter: Accessor<TaskFeedFilter>) {
    const membership = useProjectMembershipQuery()
    const queryClient = useQueryClient()

    const query = useInfiniteQuery(() => {
        const request = taskFeedRequest(filter())

        return {
            queryKey: taskKeys.feed(request),
            initialPageParam: undefined as string | undefined,
            queryFn: ({ pageParam, signal }) => taskApi.list(
                pageParam === undefined ? request : { ...request, cursor: pageParam },
                signal,
            ),
            getNextPageParam: lastPage => lastPage.nextCursor,
        }
    })

    const waiting = () => filter().project !== 'all' && !membership.data
    // membership 失敗時走清單原本的錯誤與重試
    const membershipFailed = () => waiting() && membership.isError
    return mergeProps(query, {
        get data() {
            return waiting() ? undefined : query.data && scopeFeed(query.data, membership.data, filter().project)
        },
        get isLoading() {
            return query.isLoading || (waiting() && !membership.isError)
        },
        get isSuccess() {
            return query.isSuccess && !waiting()
        },
        get isError() {
            return query.isError || membershipFailed()
        },
        refetch: () => {
            if (membershipFailed()) void queryClient.invalidateQueries({ queryKey: projectKeys.all })
            return query.refetch()
        },
    })
}

export function useTaskFeedFirstId(filter: Accessor<TaskFeedFilter>) {
    const queryClient = useQueryClient()

    return () => {
        const data = queryClient.getQueryData<TaskFeedData>(taskKeys.feed(taskFeedRequest(filter())))
        const members = queryClient.getQueryData<ProjectMembership>(projectKeys.membership())
        return data && scopeFeed(data, members, filter().project).pages.find(page => page.items.length > 0)?.items[0]?.id
    }
}

export function useTaskDetailQuery(taskId: Accessor<string | undefined>) {
    return useQuery(() => {
        const id = taskId()
        const request: TaskApi.GetTaskRequest | undefined = id
            ? { taskId: id }
            : undefined

        return {
            queryKey: request
                ? taskKeys.detail(request)
                : taskKeys.details(),
            enabled: Boolean(request),
            queryFn: async () => {
                if (!request) {
                    throw new Error('Task detail query requires a task ID.')
                }

                return taskApi.detail(request)
            },
        }
    })
}

export function useSamplerListQuery() {
    return useQuery(() => ({
        queryKey: samplerKeys.list(),
        queryFn: () => taskApi.listSamplers(),
    }))
}

export function useLoraListQuery(enabled: Accessor<boolean>) {
    return useQuery(() => ({
        queryKey: loraKeys.list(),
        enabled: enabled(),
        queryFn: () => taskApi.listLoras(),
    }))
}

export function useCreateTaskMutation() {
    const queryClient = useQueryClient()

    return useMutation(() => ({
        mutationKey: taskKeys.create(),
        mutationFn: (request: TaskApi.CreateTaskRequest) => taskApi.create(request),
        onSuccess: task => {
            updateCreatedTaskCache(queryClient, task)
            refreshImageListCache(queryClient)
        },
    }))
}

export function useRenameTaskMutation() {
    const queryClient = useQueryClient()

    return useMutation(() => ({
        mutationFn: (
            request: TaskApi.RenameTaskParams & TaskApi.RenameTaskRequest,
        ) => taskApi.rename(request),
        onSuccess: task => {
            updateRenamedTaskCache(queryClient, task)
            refreshImageListCache(queryClient)
        },
    }))
}

export function useTaskFlagMutation() {
    const queryClient = useQueryClient()

    return useMutation(() => ({
        mutationFn: (request: TaskApi.UpdateTaskFlagsRequest) => taskApi.setFlags(request),
        onSuccess: result => {
            updateTaskFlagsCache(queryClient, result.tasks)
            refreshImageListCache(queryClient)
        },
    }))
}

export function useDeleteSelectedTasksMutation() {
    const queryClient = useQueryClient()

    return useMutation(() => ({
        mutationFn: (request: Extract<TaskApi.DeleteTasksRequest, { scope: 'selected' }>) => (
            taskApi.removeTasks(request)
        ),
        onSuccess: result => {
            applyTasksRemoved(queryClient, result.ids)
        },
    }))
}

export function useDeleteDiscardedTasksMutation() {
    const queryClient = useQueryClient()

    return useMutation(() => ({
        mutationFn: () => taskApi.removeTasks({ scope: 'discard' }),
        onSuccess: result => {
            applyTasksRemoved(queryClient, result.ids)
        },
    }))
}

export function useDeleteTaskMutation() {
    const queryClient = useQueryClient()

    return useMutation(() => ({
        mutationFn: (request: TaskApi.DeleteTaskRequest) => taskApi.removeTask(request),
        onSuccess: result => {
            applyTasksRemoved(queryClient, [result.id])
        },
    }))
}
