import { Select as ArkSelect, createListCollection } from '@ark-ui/solid'
import { Check, ChevronDown, Search } from 'lucide-solid'
import { createMemo, createSignal, For, onCleanup, onMount, Show } from 'solid-js'
import { Portal } from 'solid-js/web'

import { Badge } from '#/components/base/Badge'
import { t } from '#/lib/i18n'
import { theme } from '#/lib/theme'
import { mergeClasses } from '#/utils/style'

import type { BadgeTone } from '#/components/base/Badge'

export type SelectOption = {
    label: string
    value: string
    badge?: string
    badgeTone?: BadgeTone
}

type SelectProps = {
    badgeTone?: BadgeTone | undefined
    label: string
    options: SelectOption[]
    value: string
    valueBadge?: string | null | undefined
    valueBadgeTone?: BadgeTone | undefined
    disabled?: boolean
    unused?: boolean | undefined
    searchable?: boolean
    onChange?: (value: string) => void
    classes?: {
        root?: string
        label?: string
        trigger?: string
        content?: string
        item?: string
    }
}
export function Select(props: SelectProps) {
    const [open, setOpen] = createSignal(false)
    const [query, setQuery] = createSignal('')
    const [highlighted, setHighlighted] = createSignal<string | null>(null)
    const options = createMemo(() => {
        const needle = query().trim().toLowerCase()
        return needle ? props.options.filter(option => option.label.toLowerCase().includes(needle)) : props.options
    })
    const collection = createMemo(() => createListCollection({
        items: options(),
    }))
    const selected = () => props.unused ? undefined : props.options.find(option => option.value === props.value)
    let trigger: HTMLButtonElement | undefined
    let search: HTMLInputElement | undefined

    const changeQuery = (value: string) => {
        setQuery(value)
        setHighlighted(options()[0]?.value ?? null)
    }

    const onTriggerKeyDown = (event: KeyboardEvent) => {
        if (!props.searchable || props.disabled || props.unused || event.key.length !== 1 || event.key === ' ' || event.ctrlKey || event.metaKey || event.altKey) {
            return
        }
        event.preventDefault()
        changeQuery(event.key)
        setOpen(true)
    }
    onMount(() => trigger?.addEventListener('keydown', onTriggerKeyDown))
    onCleanup(() => trigger?.removeEventListener('keydown', onTriggerKeyDown))

    return (
        <ArkSelect.Root
            collection={collection()}
            value={[props.value]}
            disabled={props.disabled || props.unused}
            open={open()}
            onOpenChange={details => {
                setOpen(details.open)
                if (!details.open) {
                    setQuery('')
                }
            }}
            highlightedValue={highlighted()}
            onHighlightChange={details => setHighlighted(details.highlightedValue)}
            onValueChange={details => {
                const value = details.value[0]

                if (value !== undefined) {
                    props.onChange?.(value)
                }
            }}
            class={mergeClasses('flex min-w-0 flex-col gap-1.5', props.classes?.root)}
        >
            <ArkSelect.Label class={mergeClasses('text-xs leading-none text-fg-muted', props.classes?.label)}>
                {props.label}
            </ArkSelect.Label>
            <ArkSelect.Control>
                <ArkSelect.Trigger
                    ref={element => { trigger = element }}
                    class={mergeClasses(
                        'flex h-7 w-full min-w-0 items-center justify-between gap-2 rounded-md border border-field-border bg-field px-3 text-left text-xs leading-none text-fg outline-none focus:border-accent focus:ring-2 focus:ring-accent/40',
                        theme.field.disabled,
                        props.unused && theme.field.unused,
                        props.classes?.trigger,
                    )}
                >
                    <span class='flex min-w-0 flex-1 items-center gap-1.5'>
                        <span class='min-w-0 truncate'>{selected()?.label}</span>
                        <Show when={selected() && props.valueBadge}>
                            {badge => <Badge tone={props.valueBadgeTone}>{badge()}</Badge>}
                        </Show>
                        <Show when={selected()?.badge}>
                            {badge => (
                                <Badge tone={selected()?.badgeTone ?? props.badgeTone}>{badge()}</Badge>
                            )}
                        </Show>
                    </span>
                    <ArkSelect.Indicator class='shrink-0 text-fg-secondary'>
                        <ChevronDown
                            size={15}
                            strokeWidth={2}
                        />
                    </ArkSelect.Indicator>
                </ArkSelect.Trigger>
            </ArkSelect.Control>

            <Portal>
                <ArkSelect.Positioner class='z-50'>
                    <ArkSelect.Content
                        class={mergeClasses(
                            'mt-1 flex max-h-[min(var(--available-height),320px)] min-w-[var(--reference-width)] flex-col overflow-hidden rounded-md border border-line bg-elevated shadow-xl',
                            props.classes?.content,
                        )}
                        onFocus={event => {
                            if (event.target === event.currentTarget) {
                                search?.focus()
                            }
                        }}
                    >
                        <Show when={props.searchable}>
                            <div class='shrink-0 border-b border-line-subtle p-1'>
                                <div class='relative flex min-w-0 items-center'>
                                    <span class='pointer-events-none absolute left-3 flex text-fg-muted'>
                                        <Search
                                            size={14}
                                            strokeWidth={1.7}
                                        />
                                    </span>
                                    <input
                                        ref={element => { search = element }}
                                        type='text'
                                        value={query()}
                                        placeholder={t('common.searchPlaceholder')}
                                        class='h-7 w-full min-w-0 rounded-md border border-field-border bg-field px-3 pl-9 text-xs leading-none text-fg outline-none placeholder:text-fg-muted focus:border-accent focus:ring-2 focus:ring-accent/40'
                                        onInput={event => changeQuery(event.currentTarget.value)}
                                        onKeyDown={event => {
                                            if ([' ', 'Home', 'End', 'ArrowLeft', 'ArrowRight'].includes(event.key)) {
                                                event.stopPropagation()
                                            }
                                        }}
                                    />
                                </div>
                            </div>
                        </Show>
                        <ArkSelect.List class='scrollbar-thin min-h-0 overflow-y-auto p-1 outline-none'>
                            <Show when={options().length === 0}>
                                <div class='px-2 py-3 text-center text-[11px] leading-relaxed text-fg-muted'>
                                    {t('common.noMatches')}
                                </div>
                            </Show>
                            <For each={options()}>
                                {option => (
                                    <ArkSelect.Item
                                        item={option}
                                        class={mergeClasses(
                                            'flex h-8 cursor-default items-center justify-between gap-2 rounded px-2 text-xs text-fg outline-none data-[highlighted]:bg-accent/20',
                                            props.classes?.item,
                                        )}
                                    >
                                        <span class='flex min-w-0 flex-1 items-center gap-1.5'>
                                            <ArkSelect.ItemText class='min-w-0 truncate'>
                                                {option.label}
                                            </ArkSelect.ItemText>
                                            <Show when={option.badge}>
                                                {badge => (
                                                    <Badge tone={option.badgeTone ?? props.badgeTone}>{badge()}</Badge>
                                                )}
                                            </Show>
                                        </span>
                                        <ArkSelect.ItemIndicator class='text-accent-fg'>
                                            <Check
                                                size={13}
                                                strokeWidth={2}
                                            />
                                        </ArkSelect.ItemIndicator>
                                    </ArkSelect.Item>
                                )}
                            </For>
                        </ArkSelect.List>
                    </ArkSelect.Content>
                </ArkSelect.Positioner>
            </Portal>
        </ArkSelect.Root>
    )
}
