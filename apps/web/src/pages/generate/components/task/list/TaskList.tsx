import { FunnelX, Inbox, Search, SearchX, TriangleAlert } from 'lucide-solid'
import { createEffect, createMemo, createSignal, For, on, Show } from 'solid-js'

import { Button } from '#/components/base/Button'
import { Loading } from '#/components/base/Loading'
import { CollapseButton, createStoredCollapse, Panel, PanelContent } from '#/components/base/Panel'
import { StatusMessage } from '#/components/base/StatusMessage'
import { Text } from '#/components/field/Text'
import { useTaskFeedQuery, useTaskFlagMutation } from '#/data/task/task.query'
import { t } from '#/lib/i18n'
import { createLoadOnScroll } from '#/lib/load-on-scroll'
import { createPullRefresh, PullRefreshIndicator } from '#/lib/pull-refresh'
import { storageKeys } from '#/lib/storage'
import { theme } from '#/lib/theme'
import { draftSourceLabel, TaskDraftItem, TaskItem, TaskItemSkeleton } from '#/pages/generate/components/task/list/TaskItem'
import { TaskProjectMobileChip, TaskProjectPicker, TaskProjectSwitcher } from '#/pages/generate/components/task/project/TaskProject'
import { taskFilterEmptyCopy } from '#/pages/generate/components/task/TaskFilterChips'
import { TaskRail } from '#/pages/generate/components/task/TaskRail'
import { createProjectScope } from '#/pages/generate/hooks/createProjectScope'
import { useGenerateSession } from '#/pages/generate/state/session'
import { createIssueSource, toFailureIssue } from '#/store/issue'
import { mergeClasses } from '#/utils/style'

import type { TaskFeedFilter } from '#/data/task/task.query'
import type { TaskRefresh } from '#/pages/generate/components/task/TaskRail'

type TaskListProps = {
    onDiscardDraft: () => void
    taskRefresh: TaskRefresh
    fill?: boolean | undefined
    onOpen?: (() => void) | undefined
}

const taskSkeletonRows = [0, 1, 2, 3, 4, 5]
const nextPageSkeletonRows = [0, 1]

export function TaskList(props: TaskListProps) {
    const generateSession = useGenerateSession()
    /* 建一次就好：JSX prop 是 getter，寫在 JSX 裡每次讀都會建新的 */
    const collapse = createStoredCollapse(storageKeys.generate.taskListCollapsed)
    const taskFeedQuery = useTaskFeedQuery(generateSession.feedFilter)
    const pullRefresh = createPullRefresh({ enabled: () => !props.taskRefresh.refreshing(), onRefresh: props.taskRefresh.refresh })
    const flagMutation = useTaskFlagMutation()
    const projectScope = createProjectScope()
    const [pickerOpen, setPickerOpen] = createSignal(false)
    const emptyCopy = () => taskFilterEmptyCopy(generateSession.feedFilter(), projectScope.name())
    const searchAllAction = () => emptyCopy().searchAll
        ? {
            action: {
                label: t('task.project.searchAll'),
                soft: true,
                icon: (
                    <Search
                        size={13}
                        strokeWidth={1.8}
                    />
                ),
                onClick: () => projectScope.select('all'),
            },
        }
        : {}
    let viewport: HTMLElement | undefined
    createEffect(on(projectScope.scope, () => viewport?.scrollTo({ top: 0 }), { defer: true }))
    createIssueSource(() => toFailureIssue('task-list-flag', () => t('task.title'), flagMutation.error, () => flagMutation.reset()))
    const loadOnScroll = createLoadOnScroll({
        canLoad: () => taskFeedQuery.hasNextPage
            && !taskFeedQuery.isFetching
            && !taskFeedQuery.isError,
        load: () => void taskFeedQuery.fetchNextPage(),
    })
    const tasks = createMemo(() => taskFeedQuery.data?.pages.flatMap(page => page.items) ?? [])
    const taskById = createMemo(() => new Map(tasks().map(task => [task.id, task])))
    const taskIds = createMemo(() => tasks().map(task => task.id))
    const retry = () => void taskFeedQuery.refetch()

    return (
        <Panel
            collapse={props.fill ? undefined : collapse}
            classes={{
                root: mergeClasses(theme.card, props.fill ? 'min-w-0 flex-1' : 'w-max max-[720px]:hidden'),
            }}
        >
            {panel => {
                const collapsed = () => !props.fill && panel.isCollapsed()
                return (
                    <div class='flex h-full min-h-0'>
                        <TaskRail
                            toggle={props.fill ? undefined : (
                                <CollapseButton
                                    collapsed={panel.isCollapsed()}
                                    onClick={panel.toggle}
                                />
                            )}
                            gridActive={false}
                            onFilterChange={generateSession.setFeedTaskFlags}
                            onNewDraft={props.onOpen}
                            refresh={props.taskRefresh}
                        />
                        <div class={mergeClasses('flex min-h-0 min-w-0 flex-col gap-2.5 pt-2.5', collapsed() ? 'w-[106px]' : props.fill ? 'flex-1' : 'w-[250px]')}>
                            <div class='flex shrink-0 px-2'>
                                <div class='flex w-0 min-w-full'>
                                    <Show
                                        when={props.fill}
                                        fallback={<TaskProjectSwitcher scope={projectScope} />}
                                    >
                                        <TaskProjectMobileChip
                                            scope={projectScope}
                                            open={pickerOpen()}
                                            onToggle={() => setPickerOpen(open => !open)}
                                        />
                                    </Show>
                                </div>
                            </div>
                            <Show when={props.fill && pickerOpen()}>
                                <TaskProjectPicker
                                    scope={projectScope}
                                    classes={{ root: 'flex-1 pb-[72px]' }}
                                    onClose={() => setPickerOpen(false)}
                                />
                            </Show>
                            <div
                                class='flex shrink-0 px-2'
                                classList={{ hidden: props.fill && pickerOpen() }}
                            >
                                <div class='flex w-0 min-w-full'>
                                    <Text
                                        label={t('task.search')}
                                        value={generateSession.state.feedSearch}
                                        placeholder={t('task.searchPlaceholder')}
                                        icon={(
                                            <Search
                                                size={14}
                                                strokeWidth={1.7}
                                            />
                                        )}
                                        classes={{ root: 'min-w-0 flex-1', label: 'hidden' }}
                                        onInput={generateSession.setFeedSearch}
                                    />
                                </div>
                            </div>
                            <PanelContent
                                viewportRef={element => {
                                    viewport = element
                                    loadOnScroll.setViewport(element)
                                    if (props.fill) pullRefresh.bind(element)
                                }}
                                classes={{
                                    root: mergeClasses(props.fill && pickerOpen() && 'hidden'),
                                    content: mergeClasses('gap-1 py-0', props.fill && 'pb-[72px]'),
                                }}
                            >
                                <PullRefreshIndicator pull={pullRefresh} />
                                <Show when={generateSession.state.draft}>
                                    <TaskDraftItem
                                        selected={generateSession.state.selectedTaskId === undefined}
                                        thumbnailOnly={collapsed()}
                                        name={generateSession.draftName()}
                                        source={draftSourceLabel(generateSession.state.draft?.source)}
                                        onSelect={() => {
                                            generateSession.clearTask()
                                            props.onOpen?.()
                                        }}
                                        onDiscard={props.onDiscardDraft}
                                    />
                                </Show>
                                <Loading.Swap
                                    loading={() => taskFeedQuery.isLoading}
                                    fallback={(
                                        <For each={taskSkeletonRows}>
                                            {() => (
                                                <TaskItemSkeleton
                                                    thumbnailOnly={collapsed()}
                                                />
                                            )}
                                        </For>
                                    )}
                                >
                                    <Show
                                        when={!taskFeedQuery.isError || taskFeedQuery.data}
                                        fallback={(
                                            <TaskListLoadError
                                                collapsed={collapsed()}
                                                onRetry={retry}
                                            />
                                        )}
                                    >
                                        <Show
                                            when={tasks().length > 0}
                                            fallback={(
                                                <Show
                                                    when={!collapsed()}
                                                    fallback={(
                                                        <CollapsedEmpty
                                                            filter={generateSession.feedFilter()}
                                                            copy={emptyCopy()}
                                                        />
                                                    )}
                                                >
                                                    <StatusMessage
                                                        kind='empty'
                                                        size='compact'
                                                        title={emptyCopy().title}
                                                        message={emptyCopy().message}
                                                        {...searchAllAction()}
                                                    />
                                                </Show>
                                            )}
                                        >
                                            <For each={taskIds()}>
                                                {taskId => (
                                                    <TaskItem
                                                        selected={taskId === generateSession.state.selectedTaskId}
                                                        task={taskById().get(taskId)!}
                                                        thumbnailOnly={collapsed()}
                                                        onSelect={() => {
                                                            generateSession.selectTask(taskId)
                                                            props.onOpen?.()
                                                        }}
                                                        onFlagChange={flag => flagMutation.mutate({
                                                            taskIds: [taskId],
                                                            flag,
                                                        })}
                                                        flagPending={flagMutation.isPending}
                                                    />
                                                )}
                                            </For>
                                        </Show>

                                        <Show when={taskFeedQuery.isError}>
                                            <TaskListLoadError
                                                collapsed={collapsed()}
                                                onRetry={retry}
                                            />
                                        </Show>
                                    </Show>

                                    <Show when={taskFeedQuery.isFetchingNextPage}>
                                        <For each={nextPageSkeletonRows}>
                                            {() => <TaskItemSkeleton thumbnailOnly={collapsed()} />}
                                        </For>
                                    </Show>
                                    <Show when={taskFeedQuery.hasNextPage && !taskFeedQuery.isError}>
                                        <div
                                            ref={loadOnScroll.setTrigger}
                                            class='h-px'
                                        />
                                    </Show>
                                </Loading.Swap>
                            </PanelContent>
                        </div>
                    </div>
                )
            }}
        </Panel>
    )
}

function TaskListLoadError(props: { collapsed: boolean, onRetry: () => void }) {
    return (
        <Show
            when={!props.collapsed}
            fallback={<CollapsedLoadError onRetry={props.onRetry} />}
        >
            <StatusMessage
                kind='load-error'
                size='compact'
                message={t('task.loadFailed')}
                onRetry={props.onRetry}
            />
        </Show>
    )
}

function CollapsedLoadError(props: { onRetry: () => void }) {
    return (
        <div class='flex w-full items-center justify-center rounded-lg border border-transparent p-1.5'>
            <Button
                variant='ghost'
                title={`${t('task.loadFailed')} ${t('task.clickToRetry')}`}
                classes={{ root: 'grid size-18 shrink-0 place-items-center rounded-md border border-dashed border-line p-0 text-danger-fg hover:bg-hover' }}
                onClick={props.onRetry}
            >
                <TriangleAlert
                    size={20}
                    strokeWidth={1.6}
                />
            </Button>
        </div>
    )
}

function CollapsedEmpty(props: { filter: TaskFeedFilter, copy: { title: string, message: string } }) {
    const copy = () => props.copy
    const icon = { size: 22, strokeWidth: 1.6 }

    return (
        <div class='flex w-full items-center justify-center rounded-lg border border-transparent p-1.5'>
            <div
                title={`${copy().title} · ${copy().message}`}
                class='grid size-18 shrink-0 place-items-center rounded-md border border-dashed border-line text-fg-muted'
            >
                {props.filter.search.trim() !== ''
                    ? <SearchX {...icon} />
                    : props.filter.taskFlags !== undefined
                        ? <FunnelX {...icon} />
                        : <Inbox {...icon} />}
            </div>
        </div>
    )
}
