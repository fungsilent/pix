import { Undo2 } from 'lucide-solid'
import { Show } from 'solid-js'

import { Button } from '#/components/base/Button'
import { Loading } from '#/components/base/Loading'
import { DetailSection } from '#/components/detail'
import { Number, Select, Text } from '#/components/field'
import { t } from '#/lib/i18n'
import { alignImageSize, imageSizeStep } from '#/utils/image-size'

import type { SelectOption } from '#/components/field'
import type { Accessor } from 'solid-js'

export type TaskConfigValues = {
    workflowId: string
    workflowRevision: number | 'latest'
    seed: string | null
    seedPlaceholder: string
    steps: number | null
    cfg: number | null
    width: number | null
    height: number | null
    batch: number | null
    sampler: string | null
}

export type TaskConfigData = {
    values: Accessor<TaskConfigValues>
    workflowOptions: Accessor<SelectOption[]>
    samplerOptions: Accessor<SelectOption[]>
}

export type TaskConfigCreateData = TaskConfigData & {
    revisionOptions: Accessor<SelectOption[]>
    revisionValue: Accessor<string>
    restorableSeed: Accessor<string | null>
    workflowLoading: Accessor<boolean>
    workflowError: Accessor<boolean>
    samplerLoading: Accessor<boolean>
    samplerError: Accessor<boolean>
}

export type TaskConfigActions = {
    onWorkflowChange: (value: string) => void
    onRevisionChange: (value: string) => void
    onSeedChange: (value: string) => void
    onRestoreSeed: () => void
    onStepsChange: (value: number) => void
    onCfgChange: (value: number) => void
    onWidthChange: (value: number) => void
    onHeightChange: (value: number) => void
    onBatchChange: (value: number) => void
    onSamplerChange: (value: string) => void
}

type TaskConfigProps = {
    mode: 'create'
    data: TaskConfigCreateData
    actions: TaskConfigActions
    loading: Accessor<boolean>
} | {
    mode: 'view'
    data: TaskConfigData
    loading: Accessor<boolean>
}

export function TaskConfig(props: TaskConfigProps) {
    const isCreate = () => props.mode === 'create'
    const values = () => props.data.values()
    const workflowLoading = () => props.mode === 'create' ? props.data.workflowLoading() : false
    const workflowError = () => props.mode === 'create' ? props.data.workflowError() : false
    const samplerLoading = () => props.mode === 'create' ? props.data.samplerLoading() : false
    const samplerError = () => props.mode === 'create' ? props.data.samplerError() : false
    const restorableSeed = () => props.mode === 'create' ? props.data.restorableSeed() : null

    const onWorkflowChange = (value: string) => {
        if (props.mode === 'create') {
            props.actions.onWorkflowChange(value)
        }
    }

    const revisionOptions = () => props.mode === 'create' ? props.data.revisionOptions() : []
    const showRevision = () => revisionOptions().length > 1

    const onRevisionChange = (value: string) => {
        if (props.mode === 'create') {
            props.actions.onRevisionChange(value)
        }
    }

    const onSeedChange = (value: string) => {
        if (props.mode === 'create') {
            props.actions.onSeedChange(value)
        }
    }

    const onRestoreSeed = () => {
        if (props.mode === 'create') {
            props.actions.onRestoreSeed()
        }
    }

    const onStepsChange = (value: number) => {
        if (props.mode === 'create') {
            props.actions.onStepsChange(value)
        }
    }

    const onCfgChange = (value: number) => {
        if (props.mode === 'create') {
            props.actions.onCfgChange(value)
        }
    }

    const onWidthChange = (value: number) => {
        if (props.mode === 'create') {
            props.actions.onWidthChange(value)
        }
    }

    const onHeightChange = (value: number) => {
        if (props.mode === 'create') {
            props.actions.onHeightChange(value)
        }
    }

    const onBatchChange = (value: number) => {
        if (props.mode === 'create') {
            props.actions.onBatchChange(value)
        }
    }

    const revisionBadge = () => {
        const revision = values().workflowRevision
        return revision === 'latest' ? t('workflow.revision.latest') : t('workflow.revision.short', { revision })
    }

    const onSamplerChange = (value: string) => {
        if (props.mode === 'create') {
            props.actions.onSamplerChange(value)
        }
    }

    return (
        <DetailSection
            title={t('common.config')}
            inert={props.loading()}
        >
            <Loading.Control loading={() => props.loading() || workflowLoading()}>
                <div class='flex min-w-0 gap-2'>
                    <Select
                        label={t('fields.workflowTemplate')}
                        value={values().workflowId}
                        options={props.data.workflowOptions()}
                        valueBadge={showRevision() ? null : revisionBadge()}
                        valueBadgeTone={values().workflowRevision === 'latest' ? 'info' : 'neutral'}
                        badgeTone='warning'
                        disabled={!isCreate() || workflowLoading() || workflowError() || props.data.workflowOptions().length === 0}
                        classes={{ root: 'flex-1' }}
                        onChange={onWorkflowChange}
                    />
                    <Show when={showRevision()}>
                        <Select
                            label={t('fields.revision')}
                            value={props.mode === 'create' ? props.data.revisionValue() : ''}
                            options={revisionOptions()}
                            classes={{ root: 'w-[120px] shrink-0' }}
                            onChange={onRevisionChange}
                        />
                    </Show>
                </div>
            </Loading.Control>

            <Loading.Control loading={props.loading}>
                <Text
                    label={t('fields.seed')}
                    value={values().seed ?? ''}
                    placeholder={values().seedPlaceholder}
                    disabled={!isCreate()}
                    unused={values().seed === null}
                    onInput={onSeedChange}
                    action={(
                        <Show when={isCreate()}>
                            <Button
                                title={t('task.useTaskSeed')}
                                disabled={!restorableSeed() || values().seed === null}
                                classes={{ root: 'size-7 p-0' }}
                                onClick={onRestoreSeed}
                            >
                                <Undo2
                                    size={13}
                                    strokeWidth={2}
                                />
                            </Button>
                        </Show>
                    )}
                />
            </Loading.Control>

            <div class='grid min-w-0 grid-cols-2 gap-2'>
                <Loading.Control loading={props.loading}>
                    <Number
                        label={t('fields.steps')}
                        min={1}
                        max={100}
                        value={values().steps ?? 0}
                        disabled={!isCreate()}
                        unused={values().steps === null}
                        onChange={onStepsChange}
                    />
                </Loading.Control>
                <Loading.Control loading={props.loading}>
                    <Number
                        label={t('fields.cfg')}
                        min={0}
                        max={100}
                        value={values().cfg ?? 0}
                        disabled={!isCreate()}
                        unused={values().cfg === null}
                        onChange={onCfgChange}
                    />
                </Loading.Control>
            </div>

            <div class='grid min-w-0 grid-cols-2 gap-2'>
                <Loading.Control loading={props.loading}>
                    <Number
                        label={t('fields.width')}
                        min={64}
                        max={4096}
                        step={imageSizeStep}
                        value={values().width ?? 0}
                        disabled={!isCreate()}
                        unused={values().width === null}
                        onChange={onWidthChange}
                        onCommit={value => onWidthChange(alignImageSize(value))}
                    />
                </Loading.Control>
                <Loading.Control loading={props.loading}>
                    <Number
                        label={t('fields.height')}
                        min={64}
                        max={4096}
                        step={imageSizeStep}
                        value={values().height ?? 0}
                        disabled={!isCreate()}
                        unused={values().height === null}
                        onChange={onHeightChange}
                        onCommit={value => onHeightChange(alignImageSize(value))}
                    />
                </Loading.Control>
            </div>

            <Loading.Control loading={props.loading}>
                <Number
                    label={t('fields.batch')}
                    min={1}
                    max={16}
                    value={values().batch ?? 0}
                    disabled={!isCreate()}
                    unused={values().batch === null}
                    onChange={onBatchChange}
                />
            </Loading.Control>

            <Loading.Control loading={() => props.loading() || samplerLoading()}>
                <Select
                    label={t('fields.sampler')}
                    value={values().sampler ?? ''}
                    options={props.data.samplerOptions()}
                    searchable
                    unused={values().sampler === null}
                    disabled={!isCreate() || samplerLoading() || samplerError() || props.data.samplerOptions().length === 0}
                    onChange={onSamplerChange}
                />
            </Loading.Control>
        </DetailSection>
    )
}

export function toWorkflowRevision(task: { workflowRevision: number, currentWorkflowRevision: number }): TaskConfigValues['workflowRevision'] {
    return task.workflowRevision === task.currentWorkflowRevision ? 'latest' : task.workflowRevision
}
