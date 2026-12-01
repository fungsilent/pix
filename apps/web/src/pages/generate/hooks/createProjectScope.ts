import { useProjectListQuery } from '#/data/project/project.query'
import { t } from '#/lib/i18n'
import { useGenerateSession } from '#/pages/generate/state/session'

import type { ProjectScope } from '#/data/task/task.query'

export function createProjectScope() {
    const generateSession = useGenerateSession()
    const projectListQuery = useProjectListQuery()
    const scope = () => generateSession.state.feedProject
    const project = () => projectListQuery.data?.find(item => item.id === scope())

    const name = () => {
        const current = scope()
        if (current === 'all') return t('task.project.all')
        if (current === 'unsorted') return t('task.project.unsorted')
        return project()?.name ?? ''
    }

    return {
        scope,
        name,
        project,
        count: () => project()?.taskCount,
        select: (next: ProjectScope) => generateSession.setFeedProject(next),
    }
}

export type ProjectScopeView = ReturnType<typeof createProjectScope>
