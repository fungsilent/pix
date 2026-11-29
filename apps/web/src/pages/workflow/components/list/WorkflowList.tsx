import { Plus } from 'lucide-solid'
import { For, Show } from 'solid-js'

import { Badge } from '#/components/base/Badge'
import { Bar } from '#/components/base/Bar'
import { Button } from '#/components/base/Button'
import { Line } from '#/components/base/Line'
import { Loading } from '#/components/base/Loading'
import { DetailTitle } from '#/components/detail'
import { t } from '#/lib/i18n'
import { theme } from '#/lib/theme'
import { useWorkflowStore } from '#/pages/workflow/state/store'
import { mergeClasses } from '#/utils/style'

const listSkeletonRows = [0, 1, 2, 3, 4, 5, 6, 7]

type WorkflowListProps = {
    fill?: boolean
    onOpen?: () => void
}

export function WorkflowList(props: WorkflowListProps) {
    const page = useWorkflowStore()
    const listQuery = page.listQuery
    const active = () => page.summaries().filter(item => item.archivedAt === null)
    const archived = () => page.summaries().filter(item => item.archivedAt !== null)
    const draftId = () => page.state.createDraftId
    const draftName = page.form.useSelector(state => state.values.name)

    return (
        <aside class={mergeClasses(theme.card, 'flex flex-col bg-surface', props.fill ? 'min-w-0 flex-1' : 'w-[200px] flex-none')}>
            <Bar.Root classes={{ root: 'pl-3 pr-2' }}>
                <Bar.Group>
                    <Bar.Title>{t('workflow.title')}</Bar.Title>
                </Bar.Group>
                <Bar.Actions>
                    <Button
                        size='bar'
                        variant='ghost'
                        classes={{ root: 'size-7 shrink-0 p-0' }}
                        onClick={() => {
                            page.startCreate()
                            props.onOpen?.()
                        }}
                    >
                        <Plus
                            size={15}
                            strokeWidth={1.8}
                        />
                    </Button>
                </Bar.Actions>
            </Bar.Root>

            <div class={mergeClasses('scrollbar-thin flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-2', props.fill ? 'pb-[72px]' : 'pb-3')}>
                <Loading.Swap
                    loading={() => listQuery.isLoading}
                    fallback={(
                        <For each={listSkeletonRows}>
                            {() => <Loading.Skeleton class='h-8 shrink-0 rounded-md' />}
                        </For>
                    )}
                >
                    <Show when={draftId()}>
                        {value => (
                            <Row
                                id={value()}
                                name={draftName() || t('common.untitled')}
                                archived={false}
                                onOpen={props.onOpen}
                            />
                        )}
                    </Show>

                    <For each={active()}>
                        {item => (
                            <Row
                                id={item.id}
                                name={item.name}
                                archived={false}
                                onOpen={props.onOpen}
                            />
                        )}
                    </For>

                    <Show when={archived().length > 0}>
                        <Line />
                        <div class='px-2.5 py-1'>
                            <DetailTitle>{t('workflow.archivedTitle')}</DetailTitle>
                        </div>
                        <For each={archived()}>
                            {item => (
                                <Row
                                    id={item.id}
                                    name={item.name}
                                    archived
                                    onOpen={props.onOpen}
                                />
                            )}
                        </For>
                    </Show>
                </Loading.Swap>
            </div>
        </aside>
    )
}

type RowProps = {
    id: string
    name: string
    archived: boolean
    onOpen: (() => void) | undefined
}

function Row(props: RowProps) {
    const page = useWorkflowStore()
    const selected = () => page.state.selectedId === props.id || page.state.createDraftId === props.id
    const label = () => page.state.createDraftId === props.id || page.state.selectedId === props.id
        ? page.draftLabel()
        : null
    const select = () => {
        if (page.state.createDraftId !== props.id) page.selectWorkflow(props.id)
        props.onOpen?.()
    }

    return (
        <div
            class={mergeClasses(
                'flex h-8 shrink-0 items-center gap-2 rounded-md px-2.5',
                selected()
                    ? theme.selected
                    : 'text-fg-secondary hover:bg-elevated',
                props.archived && !selected() && 'text-fg-muted',
            )}
            onClick={select}
        >
            <span class='min-w-0 flex-1 truncate text-xs leading-none'>{props.name}</span>

            <Show when={label()}>
                {value => <Badge tone='neutral'>{value()}</Badge>}
            </Show>
        </div>
    )
}
