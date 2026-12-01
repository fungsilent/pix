import { projectKeys } from '#/data/project/project.key'
import { taskKeys } from '#/data/task/task.key'

import type { Event, TaskApi } from '@silent-pix/shared'
import type { QueryClient } from '@tanstack/solid-query'

export function handleProjectChanged(queryClient: QueryClient): void {
    void queryClient.invalidateQueries({ queryKey: projectKeys.all })
}

export function handleProjectRemoved(queryClient: QueryClient, projectId: string): void {
    const unsort = <T extends { projectId: string | null }>(task: T | undefined) =>
        task?.projectId === projectId ? { ...task, projectId: null } : task
    queryClient.setQueriesData<TaskApi.GetTaskResponse>({ queryKey: taskKeys.details() }, unsort)
    queryClient.setQueriesData<Event.Task.Snapshot>({ queryKey: taskKeys.snapshots() }, unsort)
    void queryClient.invalidateQueries({ queryKey: projectKeys.all })
    void queryClient.invalidateQueries({ queryKey: taskKeys.feeds() })
}
