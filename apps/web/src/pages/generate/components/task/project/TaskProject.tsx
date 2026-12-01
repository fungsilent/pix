import { ChevronDown, ChevronUp, Folder, Inbox, Layers, Pencil, Plus, Search, Trash2 } from 'lucide-solid'
import { createMemo, createSignal, For, onMount, Show } from 'solid-js'

import { Button } from '#/components/base/Button'
import { Popover } from '#/components/base/Popover'
import { Text } from '#/components/field/Text'
import { useCreateProjectMutation, useProjectListQuery } from '#/data/project/project.query'
import { t } from '#/lib/i18n'
import { theme } from '#/lib/theme'
import { createIssueSource, toFailureIssue } from '#/store/issue'
import { mergeClasses } from '#/utils/style'

import type { Project } from '#/data/project/project.api'
import type { ProjectScope } from '#/data/task/task.query'
import type { ProjectScopeView } from '#/pages/generate/hooks/createProjectScope'
import type { JSX } from 'solid-js'

const recentLimit = 8
const nameMaxLength = 80

function ScopeIcon(props: { scope: ProjectScope }) {
    const icon = { size: 14, strokeWidth: 1.7 }
    return (
        <Show
            when={props.scope === 'all'}
            fallback={props.scope === 'unsorted' ? <Inbox {...icon} /> : <Folder {...icon} />}
        >
            <Layers {...icon} />
        </Show>
    )
}

/* MARK: Chip */

type TaskProjectChipProps = {
    scope: ProjectScopeView
    open: boolean
    mobile?: boolean | undefined
}

function TaskProjectChip(props: TaskProjectChipProps) {
    return (
        <span
            class={mergeClasses(
                'flex h-7 w-full min-w-0 items-center gap-1.5 rounded-md border border-field-border px-2 text-xs text-fg [&_svg]:shrink-0',
                props.open ? 'bg-selected' : 'bg-field hover:bg-hover',
            )}
        >
            <span class='flex text-fg-muted'><ScopeIcon scope={props.scope.scope()} /></span>
            <span class='min-w-0 flex-1 truncate text-left font-medium'>{props.scope.name()}</span>
            <Show when={props.mobile && props.scope.count() !== undefined}>
                <span class='shrink-0 text-[11px] text-fg-muted tabular-nums'>{props.scope.count()}</span>
            </Show>
            <span class='flex text-fg-muted'>
                <Show
                    when={props.mobile && props.open}
                    fallback={(
                        <ChevronDown
                            size={13}
                            strokeWidth={1.8}
                        />
                    )}
                >
                    <ChevronUp
                        size={13}
                        strokeWidth={1.8}
                    />
                </Show>
            </span>
        </span>
    )
}

/* MARK: Switcher (desktop) */

type TaskProjectSwitcherProps = {
    scope: ProjectScopeView
    onSelect?: (scope: ProjectScope) => void
}

export function TaskProjectSwitcher(props: TaskProjectSwitcherProps) {
    const [open, setOpen] = createSignal(false)
    const select = (scope: ProjectScope) => {
        setOpen(false)
        if (props.onSelect) props.onSelect(scope)
        else props.scope.select(scope)
    }

    return (
        <Popover
            open={open()}
            onOpenChange={setOpen}
            trigger={(
                <TaskProjectChip
                    scope={props.scope}
                    open={open()}
                />
            )}
            classes={{ trigger: 'flex w-full min-w-0 rounded-md', content: 'w-[234px]' }}
        >
            <Show when={open()}>
                <ProjectMenu
                    current={props.scope.scope()}
                    autoFocus
                    onSelect={select}
                />
            </Show>
        </Popover>
    )
}

/* MARK: Mobile chip + picker */

type TaskProjectMobileChipProps = {
    scope: ProjectScopeView
    open: boolean
    onToggle: () => void
}

export function TaskProjectMobileChip(props: TaskProjectMobileChipProps) {
    return (
        <button
            type='button'
            class='flex w-full min-w-0 rounded-md outline-none'
            onClick={() => props.onToggle()}
        >
            <TaskProjectChip
                scope={props.scope}
                open={props.open}
                mobile
            />
        </button>
    )
}

type TaskProjectPickerProps = {
    scope: ProjectScopeView
    onSelect?: (scope: ProjectScope) => void
    onClose: () => void
    classes?: { root?: string }
}

export function TaskProjectPicker(props: TaskProjectPickerProps) {
    return (
        <ProjectMenu
            current={props.scope.scope()}
            mobile
            classes={{ root: props.classes?.root }}
            onSelect={scope => {
                if (props.onSelect) props.onSelect(scope)
                else props.scope.select(scope)
                props.onClose()
            }}
        />
    )
}

/* MARK: Menu */

type MenuOption =
    | { kind: 'scope', scope: ProjectScope, label: string, count?: number | undefined }
    | { kind: 'create', name: string, disabled: boolean }

type ProjectMenuProps = {
    current: ProjectScope
    mobile?: boolean
    autoFocus?: boolean
    classes?: { root?: string | undefined }
    onSelect: (scope: ProjectScope) => void
}

function ProjectMenu(props: ProjectMenuProps) {
    const projectListQuery = useProjectListQuery()
    const createMutation = useCreateProjectMutation()
    createIssueSource(() => toFailureIssue('project-create', () => t('task.project.title'), createMutation.error, () => createMutation.reset()))
    const [query, setQuery] = createSignal('')
    const [active, setActive] = createSignal(0)
    let input: HTMLInputElement | undefined

    const projects = () => projectListQuery.data ?? []
    const finding = () => query().trim() !== ''

    const recent = createMemo(() => {
        const sorted = [...projects()].sort((a, b) => b.lastUsedAt.localeCompare(a.lastUsedAt))
        const head = sorted.slice(0, recentLimit)
        const current = sorted.find(project => project.id === props.current)
        if (current && !head.includes(current)) head.splice(recentLimit - 1, 1, current)
        return head
    })
    const matches = createMemo(() => {
        const key = query().trim().toLowerCase()
        return projects().filter(project => project.name.toLowerCase().includes(key))
    })

    const toOption = (project: Project): MenuOption => ({ kind: 'scope', scope: project.id, label: project.name, count: project.taskCount })
    const fixed = (): MenuOption[] => [
        { kind: 'scope', scope: 'all', label: t('task.project.all') },
        ...(projects().length > 0 ? [{ kind: 'scope', scope: 'unsorted', label: t('task.project.unsorted') } satisfies MenuOption] : []),
    ]
    const listed = (): MenuOption[] => {
        if (!finding()) return recent().map(toOption)
        if (matches().length > 0) return matches().map(toOption)
        const name = query().trim()
        return [{ kind: 'create', name, disabled: name.length > nameMaxLength || createMutation.isPending }]
    }
    const options = createMemo(() => [...fixed(), ...listed()])

    onMount(() => {
        const index = options().findIndex(option => option.kind === 'scope' && option.scope === props.current)
        setActive(Math.max(index, 0))
        if (props.autoFocus) requestAnimationFrame(() => input?.focus())
    })

    const choose = (option: MenuOption | undefined) => {
        if (!option) return
        if (option.kind === 'scope') {
            props.onSelect(option.scope)
            return
        }
        if (option.disabled) return
        createMutation.mutate({ name: option.name }, { onSuccess: project => props.onSelect(project.id) })
    }

    const keyDown = (event: KeyboardEvent) => {
        const count = options().length
        if (event.key === 'ArrowDown') setActive(index => (index + 1) % count)
        else if (event.key === 'ArrowUp') setActive(index => (index - 1 + count) % count)
        else if (event.key === 'Enter') choose(options()[active()])
        else return
        event.preventDefault()
    }

    const changeQuery = (value: string) => {
        setQuery(value)
        setActive(fixed().length)
    }

    const row = (option: MenuOption, index: number): JSX.Element => {
        const current = option.kind === 'scope' && option.scope === props.current
        const disabled = option.kind === 'create' && option.disabled
        return (
            <div
                class={mergeClasses(
                    'flex h-8 shrink-0 cursor-default items-center gap-2 rounded px-2 text-xs text-fg [&_svg]:shrink-0 [&_svg]:text-fg-muted',
                    current ? 'bg-selected [&_svg]:text-fg' : index === active() && 'bg-hover',
                    disabled && 'opacity-60',
                )}
                onPointerMove={() => setActive(index)}
                onClick={() => choose(option)}
            >
                <Show
                    when={option.kind === 'scope' && option}
                    fallback={(
                        <Plus
                            size={14}
                            strokeWidth={1.7}
                        />
                    )}
                >
                    {scoped => <ScopeIcon scope={scoped().scope} />}
                </Show>
                <span class='min-w-0 truncate'>
                    {option.kind === 'scope' ? option.label : t('task.project.create', { name: option.name })}
                </span>
                <Show when={option.kind === 'scope' && option.count !== undefined}>
                    <span class='ml-auto shrink-0 pl-2 text-[11px] text-fg-muted tabular-nums'>
                        {option.kind === 'scope' ? option.count : ''}
                    </span>
                </Show>
            </div>
        )
    }

    // 函式：同一個 JSX 節點插兩次會被搬走
    const separator = () => <div class='-mx-1 h-px shrink-0 bg-line-subtle' />
    const heading = (text: string) => <div class='shrink-0 px-2 pt-1.5 pb-1 text-[11px] leading-none text-fg-muted'>{text}</div>
    const action = mergeClasses('h-7 flex-1 gap-1.5 px-2 text-xs', theme.softOnElevated)

    return (
        <div class={mergeClasses('flex min-h-0 flex-col gap-2.5', props.mobile && 'px-2 pb-2', props.classes?.root)}>
            <Show when={projects().length > 0}>
                <div class='flex shrink-0'>
                    <Text
                        label={t('task.project.find')}
                        value={query()}
                        placeholder={t('task.project.find')}
                        icon={(
                            <Search
                                size={14}
                                strokeWidth={1.7}
                            />
                        )}
                        inputRef={element => { input = element }}
                        classes={{ root: 'min-w-0 flex-1', label: 'hidden', ...(props.mobile ? {} : { icon: 'left-2.5', input: 'pl-8 pr-2' }) }}
                        onInput={changeQuery}
                        onKeyDown={keyDown}
                    />
                </div>
            </Show>
            {/* PHASE 2 接上 New／Rename／Delete 的 dialog */}
            <div class='flex shrink-0 gap-1'>
                <Button
                    disabled
                    classes={{ root: action }}
                >
                    <Plus
                        size={13}
                        strokeWidth={1.8}
                    />
                    {t('task.project.new')}
                </Button>
                <Button
                    disabled
                    classes={{ root: action }}
                >
                    <Pencil
                        size={13}
                        strokeWidth={1.8}
                    />
                    {t('task.project.rename')}
                </Button>
                <Button
                    tone='danger'
                    disabled
                    classes={{ root: 'h-7 flex-1 gap-1.5 px-2 text-xs' }}
                >
                    <Trash2
                        size={13}
                        strokeWidth={1.8}
                    />
                    {t('task.project.delete')}
                </Button>
            </div>
            {separator()}
            {/* 各段之間 gap，段內的列相貼 */}
            <div class='flex shrink-0 flex-col'>
                <For each={fixed()}>{(option, index) => row(option, index())}</For>
            </div>
            {separator()}
            <div class={mergeClasses('flex min-h-0 flex-col', props.mobile && 'flex-1')}>
                <Show
                    when={projects().length > 0}
                    fallback={<div class='px-2 py-2 text-xs leading-relaxed text-fg-muted'>{t('task.project.noProjects')}</div>}
                >
                    <Show
                        when={!finding() || matches().length > 0}
                        fallback={<div class='shrink-0 px-2 py-2 text-xs text-fg-muted'>{t('task.project.noMatch')}</div>}
                    >
                        {heading(finding() ? t('task.project.results', { count: matches().length, total: projects().length }) : t('task.project.recent'))}
                    </Show>
                    <div class={mergeClasses('scrollbar-thin flex min-h-0 flex-col overflow-y-auto', props.mobile ? 'flex-1' : 'max-h-64')}>
                        <For each={listed()}>{(option, index) => row(option, fixed().length + index())}</For>
                    </div>
                </Show>
            </div>
        </div>
    )
}
