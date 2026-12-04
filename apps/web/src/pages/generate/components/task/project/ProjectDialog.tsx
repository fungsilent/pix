import { createEffect, createSignal, Match, Show, Switch } from 'solid-js'

import { Button } from '#/components/base/Button'
import { Dialog } from '#/components/base/Dialog'
import { FieldHint } from '#/components/base/FieldHint'
import { SegmentGroup } from '#/components/base/SegmentGroup'
import { Text } from '#/components/field/Text'
import {
    useCreateProjectMutation,
    useDeleteProjectMutation,
    useProjectListQuery,
    useRenameProjectMutation,
} from '#/data/project/project.query'
import { toErrorMessage } from '#/lib/error'
import { t } from '#/lib/i18n'
import { isKey } from '#/lib/interaction'

import type { Project } from '#/data/project/project.api'
import type { ProjectScope } from '#/data/task/task.query'

export const projectNameMaxLength = 80

export type ProjectDialogKind = 'new' | 'rename' | 'delete'

type ProjectDialogsProps = {
    kind: ProjectDialogKind | undefined
    project: Project | undefined
    onClose: () => void
    onSelect: (scope: ProjectScope) => void
}

export function ProjectDialogs(props: ProjectDialogsProps) {
    const close = (scope: ProjectScope) => {
        props.onClose()
        props.onSelect(scope)
    }

    return (
        <Switch>
            <Match when={props.kind === 'new'}>
                <ProjectNameDialog
                    onClose={props.onClose}
                    onSaved={project => close(project.id)}
                />
            </Match>
            <Match when={props.kind === 'rename' && props.project}>
                {project => (
                    <ProjectNameDialog
                        project={project()}
                        onClose={props.onClose}
                        onSaved={props.onClose}
                    />
                )}
            </Match>
            <Match when={props.kind === 'delete' && props.project}>
                {project => (
                    <ProjectDeleteDialog
                        project={project()}
                        onClose={props.onClose}
                        onDeleted={() => close('all')}
                    />
                )}
            </Match>
        </Switch>
    )
}

/* MARK: New／Rename */

type ProjectNameDialogProps = {
    project?: Project | undefined
    onClose: () => void
    onSaved: (project: Project) => void
}

export function ProjectNameDialog(props: ProjectNameDialogProps) {
    const projectListQuery = useProjectListQuery()
    const createMutation = useCreateProjectMutation()
    const renameMutation = useRenameProjectMutation()
    const [name, setName] = createSignal(props.project?.name ?? '')
    const [error, setError] = createSignal<() => string>()
    const renaming = () => props.project !== undefined
    const trimmed = () => name().trim()
    const taken = () => {
        const key = trimmed().toLowerCase()
        return key !== '' && (projectListQuery.data ?? []).some(project => project.id !== props.project?.id && project.name.toLowerCase() === key)
    }
    const pending = () => createMutation.isPending || renameMutation.isPending
    const blocked = () => trimmed() === '' || trimmed().length > projectNameMaxLength || taken() || trimmed() === props.project?.name

    const submit = async () => {
        if (blocked() || pending()) return
        setError()
        try {
            const project = props.project
                ? await renameMutation.mutateAsync({ projectId: props.project.id, name: trimmed() })
                : await createMutation.mutateAsync({ name: trimmed() })
            props.onSaved(project)
        }
        catch (cause) {
            setError(() => () => toErrorMessage(cause))
        }
    }

    return (
        <Dialog
            open
            title={renaming() ? t('task.project.renameTitle') : t('task.project.newTitle')}
            closeDisabled={pending()}
            onOpenChange={open => !open && props.onClose()}
            classes={{ content: 'w-[420px] max-w-full' }}
            error={error()?.()}
            footer={(
                <>
                    <Button
                        disabled={pending()}
                        size='dialog'
                        onClick={props.onClose}
                    >
                        {t('common.cancel')}
                    </Button>
                    <Button
                        tone='accent'
                        variant='solid'
                        disabled={blocked() || pending()}
                        size='dialog'
                        onClick={() => void submit()}
                    >
                        {renaming()
                            ? (pending() ? t('task.project.renaming') : t('task.project.rename'))
                            : (pending() ? t('task.project.creating') : t('task.project.createAction'))}
                    </Button>
                </>
            )}
        >
            <div class='flex flex-col gap-1.5'>
                <Text
                    label={t('task.project.name')}
                    value={name()}
                    invalid={taken()}
                    disabled={pending()}
                    // 等 dialog 自己的 focus 之後再聚焦，rename 時全選
                    inputRef={element => setTimeout(() => element.select())}
                    onInput={setName}
                    onKeyDown={event => {
                        if (!isKey(event, 'Enter')) return
                        event.preventDefault()
                        void submit()
                    }}
                />
                <Show when={taken()}>
                    <FieldHint tone='danger'>{t('task.project.nameTaken', { name: trimmed() })}</FieldHint>
                </Show>
            </div>
        </Dialog>
    )
}

/* MARK: Delete */

type ProjectDeleteDialogProps = {
    project: Project
    onClose: () => void
    onDeleted: () => void
}

function ProjectDeleteDialog(props: ProjectDeleteDialogProps) {
    const deleteMutation = useDeleteProjectMutation()
    const active = () => props.project.activeTaskCount
    const [mode, setMode] = createSignal<'keep' | 'delete'>('keep')
    createEffect(() => active() > 0 && setMode('keep'))
    const [error, setError] = createSignal<() => string>()
    const count = () => props.project.taskCount

    const hint = () => {
        if (mode() === 'delete') return t('task.project.deleteTasksHint', { count: count() })
        const keep = t('task.project.keepTasksHint', { count: count() })
        return active() > 0 ? `${keep} ${t('task.project.activeHint', { count: active() })}` : keep
    }

    const confirm = async () => {
        if (deleteMutation.isPending) return
        setError()
        try {
            await deleteMutation.mutateAsync({ projectId: props.project.id, tasks: mode() })
            props.onDeleted()
        }
        catch (cause) {
            setError(() => () => toErrorMessage(cause))
        }
    }

    return (
        <Dialog
            open
            title={t('task.project.deleteTitle', { name: props.project.name })}
            description={t('task.project.deleteDescription', { count: count() })}
            closeDisabled={deleteMutation.isPending}
            onOpenChange={open => !open && props.onClose()}
            classes={{ content: 'w-[420px] max-w-full' }}
            error={error()?.()}
            footer={(
                <>
                    <Button
                        disabled={deleteMutation.isPending}
                        size='dialog'
                        onClick={props.onClose}
                    >
                        {t('common.cancel')}
                    </Button>
                    <Button
                        tone='danger'
                        disabled={deleteMutation.isPending}
                        size='dialog'
                        onClick={() => void confirm()}
                    >
                        {deleteMutation.isPending
                            ? t('common.deleting')
                            : mode() === 'delete' ? t('task.project.deleteWithTasks', { count: count() }) : t('task.project.deleteProject')}
                    </Button>
                </>
            )}
        >
            <div class='flex flex-col gap-2'>
                <SegmentGroup
                    value={mode()}
                    disabled={deleteMutation.isPending}
                    options={[
                        { value: 'keep', label: () => t('task.project.keepTasks') },
                        { value: 'delete', label: () => t('task.project.deleteTasks'), disabled: active() > 0 },
                    ]}
                    onChange={setMode}
                />
                <p class='m-0 text-xs leading-5 text-fg-muted'>{hint()}</p>
            </div>
        </Dialog>
    )
}
