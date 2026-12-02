import { WandSparkles } from 'lucide-solid'
import { For, Show } from 'solid-js'

import { Button } from '#/components/base/Button'
import { Line } from '#/components/base/Line'
import { Loading } from '#/components/base/Loading'
import { DetailLabel, DetailTitle } from '#/components/detail'
import { Select } from '#/components/field'
import { t } from '#/lib/i18n'
import { fieldGroups, generatorFieldLabel } from '#/pages/workflow/generator-field'
import { useWorkflowStore } from '#/pages/workflow/state/store'

import type { GeneratorField, Mapping } from '@silent-pix/shared'
import type { SelectOption } from '#/components/field'
import type { WorkflowNodeOption } from '#/pages/workflow/node-option'
import type { Accessor } from 'solid-js'

const unboundValue = ''

type WorkflowMappingProps = {
    stacked?: boolean | undefined
}

export function WorkflowMapping(props: WorkflowMappingProps) {
    const page = useWorkflowStore()
    const configSchema = page.form.useSelector(state => state.values.configSchema)
    const isLoading = page.isDetailLoading

    return (
        <div
            class={props.stacked ? 'flex flex-col gap-3' : 'grid grid-cols-[max-content_minmax(0,1fr)_136px] items-start gap-x-2 gap-y-3'}
            inert={isLoading()}
        >
            <For each={fieldGroups}>
                {(group, index) => (
                    <>
                        <Show when={index() > 0}>
                            <div class='col-span-3'>
                                <Line />
                            </div>
                        </Show>
                        <div class='col-span-3 flex items-center justify-between py-1'>
                            <DetailTitle>{group.label()}</DetailTitle>
                            <Show when={index() === 0}>
                                <Button
                                    variant='ghost'
                                    class='-my-1.5 h-6 gap-1.5 rounded px-2 font-medium'
                                    disabled={!page.canAutoMap()}
                                    onClick={() => page.autoMap()}
                                >
                                    <WandSparkles
                                        size={13}
                                        strokeWidth={1.8}
                                    />
                                    {t('workflow.mapping.autoMap')}
                                </Button>
                            </Show>
                        </div>
                        <Show when={index() === 0 && !props.stacked}>
                            <DetailLabel>{t('workflow.mapping.field')}</DetailLabel>
                            <DetailLabel>{t('workflow.mapping.node')}</DetailLabel>
                            <DetailLabel>{t('workflow.mapping.input')}</DetailLabel>
                        </Show>
                        <For each={group.fields}>
                            {field => (
                                <MappingRow
                                    field={field}
                                    binding={configSchema()[field]}
                                    loading={isLoading}
                                    nodeOptions={page.graphState().nodeOptions}
                                    readOnly={page.isReadOnly()}
                                    stacked={props.stacked}
                                    onChange={(target, value) => page.setMapping(target, value)}
                                />
                            )}
                        </For>
                    </>
                )}
            </For>
        </div>
    )
}

type MappingRowProps = {
    field: GeneratorField
    binding: Mapping | undefined
    loading: Accessor<boolean>
    nodeOptions: WorkflowNodeOption[]
    readOnly: boolean
    stacked: boolean | undefined
    onChange: (field: GeneratorField, value: Mapping | undefined) => void
}

function MappingRow(props: MappingRowProps) {
    const fieldLabel = () => generatorFieldLabel(props.field)
    const selectedNode = () => props.nodeOptions.find(option => option.nodeId === props.binding?.nodeId)

    const nodeItems = (): SelectOption[] => {
        const options: SelectOption[] = props.nodeOptions.map(option => ({
            label: `${option.nodeId} · ${option.label}`,
            value: option.nodeId,
        }))
        const nodeId = props.binding?.nodeId

        if (nodeId && !selectedNode()) {
            options.unshift({ badge: t('workflow.mapping.missing'), label: nodeId, value: nodeId })
        }

        return [{ label: t('workflow.mapping.unbound'), value: unboundValue }, ...options]
    }

    const inputItems = (): SelectOption[] => {
        const inputs = selectedNode()?.inputs ?? []
        const options: SelectOption[] = inputs.map(input => ({ label: input, value: input }))
        const input = props.binding?.input

        if (input && !inputs.includes(input)) {
            options.unshift({ badge: t('workflow.mapping.missing'), label: input, value: input })
        }

        return options
    }

    const changeNode = (value: string) => {
        if (value === unboundValue) {
            props.onChange(props.field, undefined)
            return
        }

        const node = props.nodeOptions.find(option => option.nodeId === value)
        const input = node?.inputs[0] ?? props.binding?.input ?? ''

        props.onChange(props.field, { nodeId: value, input })
    }

    return (
        <div class={props.stacked ? 'flex flex-col gap-1.5' : 'contents'}>
            <span class={props.stacked ? 'flex min-w-0 items-center' : 'flex h-7 min-w-0 items-center'}>
                <DetailLabel>{fieldLabel()}</DetailLabel>
            </span>

            <Loading.Mask loading={props.loading}>
                <Select
                    label={t('workflow.mapping.nodeLabel', { field: fieldLabel() })}
                    value={props.binding?.nodeId ?? unboundValue}
                    options={nodeItems()}
                    disabled={props.readOnly}
                    onChange={changeNode}
                    badgeTone='danger'
                    classes={{ label: 'hidden' }}
                />
            </Loading.Mask>

            <Loading.Mask loading={props.loading}>
                <Show
                    when={props.binding}
                    fallback={<div class='h-7 rounded-md border border-dashed border-line' />}
                >
                    {binding => (
                        <Select
                            label={t('workflow.mapping.inputLabel', { field: fieldLabel() })}
                            value={binding().input}
                            options={inputItems()}
                            disabled={props.readOnly}
                            onChange={value => props.onChange(props.field, { nodeId: binding().nodeId, input: value })}
                            badgeTone='danger'
                            classes={{ label: 'hidden' }}
                        />
                    )}
                </Show>
            </Loading.Mask>
        </div>
    )
}
