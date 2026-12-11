import { Field } from '@ark-ui/solid'

import { isKey } from '#/lib/interaction'
import { theme } from '#/lib/theme'
import { mergeClasses } from '#/utils/style'

type NumberProps = {
    label: string
    value: number
    unused?: boolean | undefined
    min?: number
    max?: number
    step?: number
    disabled?: boolean
    onChange?: (value: number) => void
    onCommit?: (value: number) => void
    classes?: {
        root?: string
        label?: string
        input?: string
    }
}

export function Number(props: NumberProps) {
    return (
        <Field.Root class={mergeClasses('flex min-w-0 flex-col gap-1.5', props.classes?.root)}>
            <Field.Label class={mergeClasses('text-xs leading-none text-fg-muted', props.classes?.label)}>
                {props.label}
            </Field.Label>
            <Field.Input
                type='number'
                value={props.unused ? '' : props.value}
                min={props.min}
                max={props.max}
                step={props.step}
                disabled={props.disabled || props.unused}
                class={mergeClasses(
                    'number-input h-7 min-w-0 rounded-md border border-field-border bg-field px-3 text-xs leading-none text-fg outline-none focus:border-accent focus:ring-2 focus:ring-accent/40',
                    theme.field.disabled,
                    props.unused && theme.field.unused,
                    props.classes?.input,
                )}
                onInput={event => props.onChange?.(event.currentTarget.valueAsNumber)}
                onChange={event => props.onCommit?.(event.currentTarget.valueAsNumber)}
                onKeyDown={event => isKey(event, 'Enter') && props.onCommit?.(event.currentTarget.valueAsNumber)}
            />
        </Field.Root>
    )
}
