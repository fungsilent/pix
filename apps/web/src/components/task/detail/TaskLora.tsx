import { Plus, X } from 'lucide-solid'
import { Index, Show } from 'solid-js'

import { Button } from '#/components/base/Button'
import { FieldHint } from '#/components/base/FieldHint'
import { Loading } from '#/components/base/Loading'
import { DetailSection } from '#/components/detail'
import { Number, Slider } from '#/components/field'
import { splitLoraName, TaskLoraPickerDialog } from '#/components/task/detail/TaskLoraPickerDialog'
import { t } from '#/lib/i18n'
import { mergeClasses } from '#/utils/style'

import type { SelectOption } from '#/components/field'
import type { Accessor } from 'solid-js'

type TaskLoraItem = {
    id: string
    name: string
    weight: number
}

export type TaskLoraData = {
    loras: Accessor<TaskLoraItem[] | null>
}

export type TaskLoraCreateData = TaskLoraData & {
    pickerOpen: Accessor<boolean>
    options: Accessor<SelectOption[]>
    loading: Accessor<boolean>
    error: Accessor<boolean>
}

export type TaskLoraActions = {
    onWeightChange: (index: number, value: number) => void
    onRemove: (index: number) => void
    onSelection: (names: string[]) => void
    onRetry: () => void
    setPickerOpen: (open: boolean) => void
}

type TaskLoraProps = {
    mode: 'create'
    data: TaskLoraCreateData
    actions: TaskLoraActions
    loading: Accessor<boolean>
} | {
    mode: 'view'
    data: TaskLoraData
    loading: Accessor<boolean>
}

export function TaskLora(props: TaskLoraProps) {
    const isCreate = () => props.mode === 'create'
    const unused = () => props.data.loras() === null
    const loras = () => props.data.loras() ?? []
    const pickerOpen = () => props.mode === 'create' ? props.data.pickerOpen() : false
    const options = () => props.mode === 'create' ? props.data.options() : []
    const pickerLoading = () => props.mode === 'create' ? props.data.loading() : false
    const pickerError = () => props.mode === 'create' ? props.data.error() : false

    const onWeightChange = (index: number, value: number) => {
        if (props.mode === 'create') {
            props.actions.onWeightChange(index, value)
        }
    }

    const onRemove = (index: number) => {
        if (props.mode === 'create') {
            props.actions.onRemove(index)
        }
    }

    const onPickerOpenChange = (open: boolean) => {
        if (props.mode === 'create') {
            props.actions.setPickerOpen(open)
        }
    }

    const onRetry = () => {
        if (props.mode === 'create') {
            props.actions.onRetry()
        }
    }

    const apply = (names: string[]) => {
        if (props.mode === 'create') {
            props.actions.onSelection(names)
            props.actions.setPickerOpen(false)
        }
    }

    return (
        <DetailSection
            title={t('fields.lora')}
            count={!props.loading() && loras().length >= 2 ? loras().length : undefined}
            inert={props.loading()}
        >
            <Show when={loras().length > 0}>
                <div class='flex flex-col gap-2'>
                    <Index each={loras()}>
                        {(lora, index) => (
                            <Loading.Mask
                                class='rounded-lg'
                                loading={props.loading}
                            >
                                <div class='flex flex-col gap-2 rounded-lg border border-line bg-surface px-2.5 py-2'>
                                    <div class='flex h-6 items-center gap-1.5'>
                                        <span
                                            class={mergeClasses(
                                                'min-w-0 flex-1 truncate text-xs leading-none',
                                                isCreate() ? 'text-fg' : 'text-fg-secondary',
                                            )}
                                            title={lora().name}
                                        >
                                            {(({ folder, base }) => folder + base)(splitLoraName(lora().name))}
                                        </span>
                                        <Show when={isCreate()}>
                                            <Button
                                                variant='ghost'
                                                classes={{ root: 'size-6 shrink-0 rounded p-0 hover:bg-danger/15 hover:text-danger-fg' }}
                                                onClick={() => onRemove(index)}
                                            >
                                                <X
                                                    size={13}
                                                    strokeWidth={1.8}
                                                />
                                            </Button>
                                        </Show>
                                    </div>
                                    <div class='flex items-center gap-2.5'>
                                        <Slider
                                            label={t('generate.lora.weight', { name: lora().name })}
                                            value={lora().weight}
                                            min={0}
                                            max={2}
                                            step={0.05}
                                            disabled={!isCreate()}
                                            onChange={value => onWeightChange(index, value)}
                                            classes={{ root: 'flex-1' }}
                                        />
                                        <Number
                                            label={t('generate.lora.weight', { name: lora().name })}
                                            value={lora().weight}
                                            min={0}
                                            max={2}
                                            step={0.05}
                                            disabled={!isCreate()}
                                            onChange={value => onWeightChange(index, value)}
                                            classes={{
                                                root: 'w-[64px]',
                                                label: 'hidden',
                                                input: 'h-6 w-full px-2 text-center text-xs',
                                            }}
                                        />
                                    </div>
                                </div>
                            </Loading.Mask>
                        )}
                    </Index>
                </div>
            </Show>

            <Show when={!unused() && loras().length === 0}>
                <Loading.Mask loading={props.loading}>
                    <FieldHint>{t('generate.lora.none')}</FieldHint>
                </Loading.Mask>
            </Show>

            <Show when={isCreate()}>
                <Loading.Mask loading={props.loading}>
                    <Button
                        type='button'
                        tone='accent'
                        unused={unused()}
                        classes={{ root: 'w-full' }}
                        onClick={() => onPickerOpenChange(true)}
                    >
                        <Plus
                            size={13}
                            strokeWidth={1.8}
                        />
                        <span class='leading-none'>{t('generate.lora.select')}</span>
                    </Button>
                </Loading.Mask>
                <TaskLoraPickerDialog
                    open={pickerOpen()}
                    options={options()}
                    loading={pickerLoading()}
                    error={pickerError()}
                    selectedNames={loras().map(lora => lora.name)}
                    onApply={apply}
                    onRetry={onRetry}
                    onOpenChange={onPickerOpenChange}
                />
            </Show>
        </DetailSection>
    )
}
