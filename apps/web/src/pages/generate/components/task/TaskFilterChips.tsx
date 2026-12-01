import { FlagOff, FlagTriangleRight, HeartX, ListFilter } from 'lucide-solid'

import { FilterChips } from '#/components/base/FilterChips'
import { t } from '#/lib/i18n'
import { mergeClasses } from '#/utils/style'

import type { TaskApi } from '@silent-pix/shared'
import type { TaskFeedFilter } from '#/data/task/task.query'
import type { LucideProps } from 'lucide-solid'
import type { Component } from 'solid-js'

type TaskFilterChipsProps = {
    values: readonly TaskApi.TaskFilterFlag[] | undefined
    onChange: (values: TaskApi.TaskFilterFlag[] | undefined) => void
    presentation?: 'icon' | 'label'
    classes?: {
        root?: string
    }
}

type FilterOption = {
    value: TaskApi.TaskFilterFlag
    label: () => string
    Icon: Component<LucideProps>
}

const allOption = { label: () => t('common.all'), Icon: ListFilter }

const filterOptions: FilterOption[] = [
    { value: 'unflag', label: () => t('task.filter.unflag'), Icon: FlagOff },
    { value: 'pin', label: () => t('task.filter.pin'), Icon: FlagTriangleRight },
    { value: 'discard', label: () => t('task.filter.discard'), Icon: HeartX },
]

export function TaskFilterChips(props: TaskFilterChipsProps) {
    return (
        <FilterChips
            allOption={allOption}
            options={filterOptions}
            values={props.values}
            onChange={props.onChange}
            {...(props.presentation ? { presentation: props.presentation } : {})}
            classes={{
                root: mergeClasses('px-2 pb-1', props.classes?.root),
            }}
        />
    )
}

export function taskFilterEmptyCopy(filter: TaskFeedFilter, scopeName: string) {
    const flags = filter.taskFlags
    const scoped = filter.project !== 'all'

    if (filter.search.trim() !== '') {
        return scoped
            ? { title: t('task.empty.noMatchTitle'), message: t('task.empty.scopeSearchMessage', { name: scopeName }), searchAll: true }
            : { title: t('task.empty.noMatchTitle'), message: t('task.empty.searchMessage'), searchAll: false }
    }

    if (flags === undefined) {
        return scoped && filter.project !== 'unsorted'
            ? { title: t('task.empty.projectTitle'), message: t('task.empty.projectMessage'), searchAll: false }
            : { title: t('task.empty.title'), message: t('task.empty.message'), searchAll: false }
    }

    if (flags.length === 1) {
        const flag = flags[0]!

        return { title: t(`task.empty.${flag}Title`), message: t(`task.empty.${flag}Message`), searchAll: false }
    }

    return { title: t('task.empty.noMatchTitle'), message: t('task.empty.filterMessage'), searchAll: false }
}
