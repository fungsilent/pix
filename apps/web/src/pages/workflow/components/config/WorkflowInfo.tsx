import { createSignal, Show } from 'solid-js'

import { Badge } from '#/components/base/Badge'
import { Button } from '#/components/base/Button'
import { Dialog } from '#/components/base/Dialog'
import { Loading } from '#/components/base/Loading'
import { DetailRow, DetailSection } from '#/components/detail'
import { Editable, Select } from '#/components/field'
import { t } from '#/lib/i18n'
import { WorkflowDelete } from '#/pages/workflow/components/config/WorkflowDelete'
import { useWorkflowStore } from '#/pages/workflow/state/store'
import { toRevisionOptions } from '#/utils/workflow-revision'

/* 對應 TaskInfo：identity 與破壞性動作放在右欄最上面，沒有自己的標題 */
export function WorkflowInfo() {
    const page = useWorkflowStore()
    const form = page.form
    const name = form.useSelector(state => state.values.name)
    const isLoading = page.isDetailLoading

    return (
        <DetailSection inert={isLoading()}>
            <DetailRow label={t('fields.name')}>
                <form.Field name='name'>
                    {field => (
                        <Loading.Mask loading={isLoading}>
                            <Editable
                                disabled={page.isReadOnly()}
                                label={t('workflow.nameLabel')}
                                placeholder={t('common.untitled')}
                                value={name()}
                                onChange={field().handleChange}
                                onCommit={value => field().handleChange(value.trim().slice(0, 120))}
                                classes={{ root: 'w-full' }}
                            />
                        </Loading.Mask>
                    )}
                </form.Field>
            </DetailRow>

            <DetailRow label={t('fields.revision')}>
                <Loading.Mask loading={isLoading}>
                    <div class='flex min-h-5 min-w-0 items-center gap-2'>
                        <Show
                            when={page.record() && !page.isDeleted()}
                            fallback={(
                                <Show when={page.selection().revision > 0}>
                                    <span class='text-xs leading-none text-fg-secondary'>
                                        {page.selection().revision}
                                    </span>
                                </Show>
                            )}
                        >
                            <WorkflowRevisionSelect />
                        </Show>

                        <Show when={page.draftLabel()}>
                            {value => <Badge tone='neutral'>{value()}</Badge>}
                        </Show>
                    </div>
                </Loading.Mask>
            </DetailRow>

            <Show when={!page.selection().isNew && !page.isDeleted()}>
                <Loading.Mask loading={isLoading}>
                    <WorkflowDelete />
                </Loading.Mask>
            </Show>
        </DetailSection>
    )
}

function WorkflowRevisionSelect() {
    const page = useWorkflowStore()
    const [pending, setPending] = createSignal<number | null>(null)
    const options = () => toRevisionOptions(page.record()?.revisions ?? [], page.record()?.revision)

    const change = (value: string) => {
        const revision = Number(value)
        if (page.isModified()) {
            setPending(revision)
            return
        }
        void page.showRevision(revision)
    }

    const discard = () => {
        const revision = pending()
        setPending(null)
        if (revision !== null) void page.showRevision(revision)
    }

    return (
        <>
            <Select
                label={t('fields.revision')}
                value={`${page.shownRevision() ?? ''}`}
                options={options()}
                disabled={!page.canSwitchRevision()}
                onChange={change}
                classes={{ root: 'w-[150px]', label: 'hidden' }}
            />

            <Dialog
                open={pending() !== null}
                title={t('workflow.revision.discardTitle')}
                description={t('workflow.revision.discardDescription', { revision: pending() ?? 0 })}
                onOpenChange={open => !open && setPending(null)}
                classes={{ content: 'w-[420px] max-w-full' }}
                footer={(
                    <>
                        <Button
                            size='dialog'
                            onClick={() => setPending(null)}
                        >
                            {t('common.cancel')}
                        </Button>
                        <Button
                            tone='danger'
                            size='dialog'
                            onClick={discard}
                        >
                            {t('workflow.revision.discard')}
                        </Button>
                    </>
                )}
            >
                <p class='m-0 truncate font-mono text-xs text-fg-secondary'>
                    {page.selection().name || t('common.untitled')}
                </p>
            </Dialog>
        </>
    )
}
