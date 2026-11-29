import { Menu, Save } from 'lucide-solid'
import { createSignal, Show } from 'solid-js'

import { Bar } from '#/components/base/Bar'
import { Button } from '#/components/base/Button'
import { SegmentGroup } from '#/components/base/SegmentGroup'
import { t } from '#/lib/i18n'
import { theme } from '#/lib/theme'
import { WorkflowDetailContent, WorkflowLoadError } from '#/pages/workflow/components/config/WorkflowDetail'
import { GraphField } from '#/pages/workflow/components/graph/GraphPanel'
import { WorkflowList } from '#/pages/workflow/components/list/WorkflowList'
import { useWorkflowStore } from '#/pages/workflow/state/store'
import { mergeClasses } from '#/utils/style'

import type { SegmentGroupOption } from '#/components/base/SegmentGroup'
import type { WorkflowSave } from '#/pages/workflow/hooks/createWorkflowSave'

type WorkflowTab = 'detail' | 'json'

const tabOptions = [
    { value: 'detail', label: () => t('common.detail') },
    { value: 'json', label: () => t('workflow.apiJson') },
] as const satisfies readonly SegmentGroupOption<WorkflowTab>[]

type WorkflowMobileLayoutProps = {
    save: WorkflowSave
}

export function WorkflowMobileLayout(props: WorkflowMobileLayoutProps) {
    const page = useWorkflowStore()
    const save = props.save
    const [tab, setTab] = createSignal<WorkflowTab>('detail')
    const [listOpen, setListOpen] = createSignal(false)
    let detailScroll = 0

    const changeTab = (next: WorkflowTab) => {
        if (next === tab()) return
        if (tab() === 'detail') detailScroll = window.scrollY
        setTab(next)
        if (next === 'detail') requestAnimationFrame(() => window.scrollTo({ top: detailScroll }))
    }
    const openWorkflow = () => {
        setListOpen(false)
        detailScroll = 0
        window.scrollTo({ top: 0 })
    }
    const paged = () => tab() === 'detail' && !save.loadFailed()

    return (
        <form
            class='flex min-h-0 flex-1 flex-col'
            onSubmit={save.submit}
        >
            <div
                data-page-scroll={paged() ? '' : undefined}
                inert={listOpen()}
                class={mergeClasses(
                    'flex flex-col rounded-lg border border-line-subtle bg-surface [body:has(.mobile-pill)_&]:mb-[68px]',
                    paged() ? 'min-h-[calc(100dvh-40px)] [body:has(.mobile-pill)_&]:min-h-[calc(100dvh-108px)]' : 'min-h-0 flex-1',
                )}
            >
                <div class='sticky top-9 z-10 -mx-px -mt-px bg-shell'>
                    <Bar.Root classes={{ root: 'rounded-t-lg border border-line-subtle' }}>
                        <SegmentGroup
                            value={tab()}
                            options={tabOptions}
                            onChange={changeTab}
                        />
                    </Bar.Root>
                </div>
                <Show
                    when={!save.loadFailed()}
                    fallback={<WorkflowLoadError />}
                >
                    <div
                        class='flex-col'
                        classList={{ hidden: tab() !== 'detail', flex: tab() === 'detail' }}
                    >
                        <WorkflowDetailContent
                            save={save}
                            class='pt-3'
                            stacked
                        />
                    </div>
                    <div
                        class='min-h-0 flex-1 flex-col'
                        classList={{ hidden: tab() !== 'json', flex: tab() === 'json' }}
                    >
                        <GraphField editorClass='rounded-none rounded-b-[7px] border-0' />
                    </div>
                </Show>
            </div>

            <div
                data-scroll-lock={listOpen() ? '' : undefined}
                inert={!listOpen()}
                class={mergeClasses(
                    'fixed inset-x-0 top-9 bottom-0 z-[25] flex bg-shell px-1 pb-1 transition-[translate,visibility] duration-200 ease-out motion-reduce:transition-none',
                    !listOpen() && 'invisible -translate-x-full',
                )}
            >
                <WorkflowList
                    fill
                    onOpen={openWorkflow}
                />
            </div>

            <div class={theme.mobilePill}>
                <Button
                    variant='ghost'
                    classes={{
                        root: mergeClasses(
                            'h-8 shrink-0 gap-1.5 rounded-full px-4 text-[13px]',
                            listOpen() ? theme.selected : 'text-fg',
                        ),
                    }}
                    onClick={() => setListOpen(open => !open)}
                >
                    <Menu
                        size={16}
                        strokeWidth={1.8}
                    />
                    {t('workflow.title')}
                </Button>
                <Show when={save.showActions()}>
                    <span class='mx-1 h-5 w-px shrink-0 bg-line' />
                    <Show
                        when={!save.readOnlyLabel()}
                        fallback={<span class='flex h-8 shrink-0 items-center px-4 text-[13px] text-fg-muted'>{save.readOnlyLabel()}</span>}
                    >
                        <Button
                            type='submit'
                            variant='solid'
                            tone='accent'
                            disabled={!page.canSave()}
                            classes={{ root: 'h-8 gap-1.5 rounded-full px-5 text-[13px] font-semibold' }}
                        >
                            <Save
                                size={16}
                                strokeWidth={1.8}
                            />
                            {page.isSubmitting() ? t('workflow.saving') : t('common.save')}
                        </Button>
                    </Show>
                </Show>
            </div>
        </form>
    )
}
