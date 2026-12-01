import { createSignal } from 'solid-js'

import { Button } from '#/components/base/Button'
import { Dialog } from '#/components/base/Dialog'
import { toErrorMessage } from '#/lib/error'
import { t } from '#/lib/i18n'

type TaskBatchDeleteDialogProps = {
    open: boolean
    scope: 'selected' | 'discard'
    selectedCount: number
    scopeName?: string | undefined
    pending: boolean
    onOpenChange: (open: boolean) => void
    onConfirm: () => Promise<void>
}

export function TaskBatchDeleteDialog(props: TaskBatchDeleteDialogProps) {
    const [error, setError] = createSignal<() => string>()
    const isSelected = () => props.scope === 'selected'

    const confirm = async () => {
        if (props.pending) {
            return
        }

        setError()

        try {
            await props.onConfirm()
            props.onOpenChange(false)
        }
        catch (cause) {
            setError(() => () => toErrorMessage(cause))
        }
    }

    return (
        <Dialog
            open={props.open}
            title={isSelected()
                ? t('task.deleteSelectedTitle')
                : props.scopeName
                    ? t('task.deleteDiscardedInTitle', { name: props.scopeName })
                    : t('task.deleteMarkedTitle')}
            description={isSelected()
                ? t('task.deleteSelectedDescription', { count: props.selectedCount })
                : props.scopeName
                    ? <ScopeDescription name={props.scopeName} />
                    : t('task.deleteDiscardedDescription')}
            closeDisabled={props.pending}
            onOpenChange={props.onOpenChange}
            classes={{ content: 'w-[420px] max-w-full' }}
            error={error()?.()}
            footer={(
                <>
                    <Button
                        disabled={props.pending}
                        size='dialog'
                        onClick={() => props.onOpenChange(false)}
                    >
                        {t('common.cancel')}
                    </Button>
                    <Button
                        tone='danger'
                        disabled={props.pending}
                        size='dialog'
                        onClick={() => void confirm()}
                    >
                        {props.pending ? t('common.deleting') : t('common.delete')}
                    </Button>
                </>
            )}
        >
            <p class='m-0 text-xs leading-5 text-fg-secondary'>
                {isSelected()
                    ? t('task.deleteSelectedHint')
                    : t('task.deleteDiscardedHint')}
            </p>
        </Dialog>
    )
}

function ScopeDescription(props: { name: string }) {
    const parts = () => t('task.deleteDiscardedInDescription', { name: '\u0000' }).split('\u0000')
    return (
        <>
            {parts()[0]}
            <span class='font-medium text-fg'>{props.name}</span>
            {parts()[1]}
        </>
    )
}
