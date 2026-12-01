import { useMutation, useQuery, useQueryClient } from '@tanstack/solid-query'

import { projectApi } from '#/data/project/project.api'
import { projectKeys } from '#/data/project/project.key'

import type { Project } from '#/data/project/project.api'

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
