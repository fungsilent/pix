import { Save } from 'lucide-solid'
import { Show } from 'solid-js'

import { Bar } from '#/components/base/Bar'
import { Button } from '#/components/base/Button'
import { Line } from '#/components/base/Line'
import { StatusMessage } from '#/components/base/StatusMessage'
import { t } from '#/lib/i18n'
import { theme } from '#/lib/theme'
import { WorkflowInfo } from '#/pages/workflow/components/config/WorkflowInfo'
import { WorkflowMapping } from '#/pages/workflow/components/config/WorkflowMapping'
import { useWorkflowStore } from '#/pages/workflow/state/store'
import { mergeClasses } from '#/utils/style'

import type { WorkflowSave } from '#/pages/workflow/hooks/createWorkflowSave'

type WorkflowDetailProps = {
    save: WorkflowSave
}

export function WorkflowDetail(props: WorkflowDetailProps) {
    const page = useWorkflowStore()
    const save = props.save

    return (
        <form
            class={mergeClasses(theme.card, 'flex w-[480px] flex-none flex-col bg-surface')}
            onSubmit={save.submit}
        >
            <Bar.Root>
                <Bar.Group>
                    <Bar.Title>{t('common.detail')}</Bar.Title>
                </Bar.Group>
                <Show when={save.showActions()}>
                    <Bar.Actions classes={{ root: 'flex-1 justify-end' }}>
                        <Show
                            when={!save.readOnlyLabel()}
                            fallback={
                                <span class='shrink-0 text-[11.5px] leading-none text-fg-muted'>
                                    {save.readOnlyLabel()}
                                </span>
                            }
                        >
                            <Button
                                size='bar'
                                variant='solid'
                                tone='accent'
                                type='submit'
                                disabled={!page.canSave()}
                                classes={{ root: 'shrink-0 font-semibold' }}
                            >
                                <Save
                                    size={13}
                                    strokeWidth={1.7}
                                />
                                {page.isSubmitting() ? t('workflow.saving') : t('common.save')}
                            </Button>
                        </Show>
                    </Bar.Actions>
                </Show>
            </Bar.Root>

            <WorkflowDetailContent
                save={save}
                class='scrollbar-thin min-h-0 flex-1 overflow-y-auto'
            />
        </form>
    )
}

type WorkflowDetailContentProps = {
    save: WorkflowSave
    class: string
    stacked?: boolean
}

export function WorkflowDetailContent(props: WorkflowDetailContentProps) {
    const page = useWorkflowStore()

    return (
        <Show when={page.hasSelection() || page.isDetailLoading()}>
            <Show
                when={!props.save.loadFailed()}
                fallback={<WorkflowLoadError />}
            >
                <div class={mergeClasses('flex flex-col gap-3 px-4 pb-5', props.class)}>
                    <Show when={page.isDeleted()}>
                        <p class='m-0 text-xs leading-relaxed text-fg-secondary'>{t('workflow.deletedDraft')}</p>
                    </Show>
                    <div
                        class='contents'
                        inert={page.isDetailLoading()}
                    >
                        <WorkflowInfo />
                        <Line />
                        <WorkflowMapping stacked={props.stacked} />
                    </div>
                </div>
            </Show>
        </Show>
    )
}

export function WorkflowLoadError() {
    const page = useWorkflowStore()

    return (
        <div class='flex min-h-0 flex-1 items-center justify-center px-4 pb-5'>
            <StatusMessage
                kind='load-error'
                message={t('workflow.loadFailed')}
                onRetry={() => void page.detailQuery.refetch()}
            />
        </div>
    )
}
