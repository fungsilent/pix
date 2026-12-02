import { createSignal, onCleanup, Show } from 'solid-js'

import { useRefreshTasks } from '#/data/task/task.query'
import { GenerateTaskDetail } from '#/pages/generate/components/config/GenerateTaskDetail'
import { MobileBar } from '#/pages/generate/components/mobile/MobileBar'
import { MobileTaskView } from '#/pages/generate/components/mobile/MobileTaskView'
import { TaskBrowser } from '#/pages/generate/components/task/browser/TaskBrowser'
import { TaskList } from '#/pages/generate/components/task/list/TaskList'
import { GenerateWorkspace } from '#/pages/generate/components/workspace/GenerateWorkspace'
import { createGenerateIssues } from '#/pages/generate/hooks/createGenerateIssues'
import { createGenerateTaskSelection } from '#/pages/generate/hooks/createGenerateTaskSelection'
import { GenerateDetailProvider } from '#/pages/generate/state/detail'
import { useGenerateSession } from '#/pages/generate/state/session'
import { appStore } from '#/store/app'
import { mergeClasses } from '#/utils/style'

import type { TaskRefresh } from '#/pages/generate/components/task/TaskRail'

export function GeneratePage() {
    const generateSession = useGenerateSession()
    const { detail, discardDraft } = createGenerateTaskSelection()
    createGenerateIssues()
    const refreshTasks = useRefreshTasks()
    const [refreshing, setRefreshing] = createSignal(false)
    const taskRefresh: TaskRefresh = {
        refreshing,
        refresh: () => {
            if (refreshing()) return
            setRefreshing(true)
            void refreshTasks().finally(() => setRefreshing(false))
        },
    }
    onCleanup(generateSession.cancelReferenceImageUpload)

    const handleSubmit = (event: SubmitEvent) => {
        event.preventDefault()

        if (detail.editable()) {
            void generateSession.submit()
        }
    }

    return (
        <GenerateDetailProvider value={detail}>
            <form
                data-browser-refresh={appStore.state.mobile ? '' : undefined}
                class='flex min-h-0 flex-1'
                classList={{ 'gap-1 overflow-hidden': !appStore.state.mobile, 'flex-col': appStore.state.mobile }}
                onKeyDown={event => {
                    if (
                        event.key === 'Enter'
                        && event.target instanceof HTMLInputElement
                        && !event.defaultPrevented
                        && !event.isComposing
                    ) {
                        event.preventDefault()
                    }
                }}
                onSubmit={handleSubmit}
            >
                <Show
                    when={!appStore.state.mobile}
                    fallback={(
                        <GenerateMobileLayout
                            onDiscardDraft={discardDraft}
                            taskRefresh={taskRefresh}
                        />
                    )}
                >
                    <GenerateDesktopLayout
                        onDiscardDraft={discardDraft}
                        taskRefresh={taskRefresh}
                    />
                </Show>
            </form>
        </GenerateDetailProvider>
    )
}

type GenerateLayoutProps = {
    onDiscardDraft: () => void
    taskRefresh: TaskRefresh
}

/* MARK: GenerateDesktopLayout */
function GenerateDesktopLayout(props: GenerateLayoutProps) {
    const generateSession = useGenerateSession()

    return (
        <>
            <Show
                when={generateSession.state.browserOpen}
                fallback={(
                    <>
                        <TaskList
                            onDiscardDraft={props.onDiscardDraft}
                            taskRefresh={props.taskRefresh}
                        />
                        <GenerateWorkspace />
                    </>
                )}
            >
                <TaskBrowser
                    onDiscardDraft={props.onDiscardDraft}
                    taskRefresh={props.taskRefresh}
                />
            </Show>
            <GenerateTaskDetail />
        </>
    )
}

/* MARK: GenerateMobileLayout */
function GenerateMobileLayout(props: GenerateLayoutProps) {
    const generateSession = useGenerateSession()
    const [tasksOpen, setTasksOpen] = createSignal(false)
    const [barMount, setBarMount] = createSignal<HTMLDivElement>()
    const browserShown = () => tasksOpen() && generateSession.state.browserOpen
    const openTask = () => {
        setTasksOpen(false)
        window.scrollTo({ top: 0 })
    }
    const bar = () => (
        <MobileBar
            tasksOpen={tasksOpen()}
            onToggleTasks={() => setTasksOpen(open => !open)}
        />
    )

    return (
        <>
            <MobileTaskView inert={tasksOpen()} />
            <div
                data-scroll-lock={tasksOpen() ? '' : undefined}
                inert={!tasksOpen()}
                class={mergeClasses(
                    'fixed inset-x-0 top-9 bottom-0 z-[25] flex bg-shell px-1 pb-1 transition-[translate,visibility] duration-200 ease-out motion-reduce:transition-none',
                    !tasksOpen() && 'invisible -translate-x-full',
                )}
            >
                <Show
                    when={generateSession.state.browserOpen}
                    fallback={(
                        <TaskList
                            fill
                            onDiscardDraft={props.onDiscardDraft}
                            taskRefresh={props.taskRefresh}
                            onOpen={openTask}
                        />
                    )}
                >
                    <TaskBrowser
                        mobile
                        bar={tasksOpen() ? bar() : undefined}
                        barMount={tasksOpen() ? barMount() : undefined}
                        onOpen={openTask}
                        onDiscardDraft={props.onDiscardDraft}
                        taskRefresh={props.taskRefresh}
                    />
                </Show>
            </div>
            <div ref={setBarMount} />
            <Show when={!browserShown()}>
                {bar()}
            </Show>
        </>
    )
}
