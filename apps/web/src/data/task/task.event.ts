import { refreshImageListCache } from '#/data/image/image.cache'
import { projectKeys } from '#/data/project/project.key'
import { removeTaskCache, updateCreatedTaskSnapshotCache, updateTaskSnapshotsCache } from '#/data/task/task.cache'
import { refreshWorkflowRevisions } from '#/data/workflow/workflow.cache'

import type { Event } from '@pix/shared'
import type { QueryClient } from '@tanstack/solid-query'

const tasksRemovedListeners = new Set<(taskIds: string[]) => void>()

export function handleTaskChanged(
    queryClient: QueryClient,
    event: Event.Task.Changed,
): void {
    updateTaskSnapshotsCache(queryClient, event.tasks)
    refreshImageListCache(queryClient)
    refreshProjectCounts(queryClient)
}

export function handleTaskCreated(
    queryClient: QueryClient,
    event: Event.Task.Created,
): void {
    updateCreatedTaskSnapshotCache(queryClient, event.task)
    refreshImageListCache(queryClient)
    refreshProjectCounts(queryClient)
    refreshWorkflowRevisions(queryClient)
}

export function handleTaskRemoved(
    queryClient: QueryClient,
    event: Event.Task.Removed,
): void {
    applyTasksRemoved(queryClient, event.taskIds)
}

export function applyTasksRemoved(
    queryClient: QueryClient,
    taskIds: string[],
): void {
    removeTaskCache(queryClient, taskIds)
    refreshImageListCache(queryClient)
    refreshProjectCounts(queryClient)
    refreshWorkflowRevisions(queryClient)
    tasksRemovedListeners.forEach(listener => listener(taskIds))
}

function refreshProjectCounts(queryClient: QueryClient): void {
    void queryClient.invalidateQueries({ queryKey: projectKeys.list() })
}

/* 本 client 的刪除與 task.removed 事件都經 applyTasksRemoved；回傳取消訂閱 */
export function subscribeTasksRemoved(listener: (taskIds: string[]) => void): () => void {
    tasksRemovedListeners.add(listener)
    return () => {
        tasksRemovedListeners.delete(listener)
    }
}
