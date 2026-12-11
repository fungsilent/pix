import { splitProps } from 'solid-js'

import { theme } from '#/lib/theme'
import { mergeClasses } from '#/utils/style'

import type { JSX } from 'solid-js'

export type ButtonTone = 'accent' | 'danger' | 'neutral'
export type ButtonVariant = 'ghost' | 'soft' | 'solid'
type ButtonSize = 'bar' | 'compact' | 'dialog'

type ButtonProps = JSX.ButtonHTMLAttributes<HTMLButtonElement> & {
    size?: ButtonSize | undefined
    tone?: ButtonTone
    variant?: ButtonVariant
    unused?: boolean | undefined
    classes?: {
        root?: string
    }
}

/*
 * variant 表示視覺重量，tone 表示 semantic color；classes.root 只補尺寸與版位。
 * 真要覆蓋顏色也可以——mergeClasses() 走 twMerge，後面的會蓋掉前面的。
 */
const variantClass: Record<ButtonVariant, Record<ButtonTone, string>> = {
    ghost: {
        accent: 'bg-transparent text-accent-fg hover:bg-accent/15',
        danger: 'bg-transparent text-danger-fg hover:bg-danger/15',
        neutral: 'bg-transparent text-fg-muted hover:bg-hover',
    },
    soft: {
        accent: 'bg-accent/15 text-accent-fg hover:bg-accent/25',
        danger: 'bg-danger/15 text-danger-fg hover:bg-danger/25',
        neutral: 'bg-elevated text-fg-secondary hover:bg-elevated-hover',
    },
    solid: {
        accent: 'bg-accent text-on-stage hover:bg-accent-hover',
        danger: 'bg-danger text-on-stage hover:bg-danger-hover',
        neutral: 'bg-fg-secondary text-surface hover:bg-fg',
    },
}

const sizeClass: Record<ButtonSize, string> = {
    bar: 'h-7 px-3 py-0 text-xs',
    compact: 'h-7 px-2 text-[11px]',
    dialog: 'h-7 min-w-20 py-0 text-xs',
}

const toneFocusClass: Record<ButtonTone, string> = {
    accent: 'focus-visible:border-accent focus-visible:ring-accent/40',
    danger: 'focus-visible:border-danger focus-visible:ring-danger/40',
    neutral: 'focus-visible:border-accent focus-visible:ring-accent/40',
}

export function Button(props: ButtonProps) {
    const [local, rest] = splitProps(props, ['size', 'tone', 'variant', 'unused', 'classes', 'class', 'type', 'disabled', 'children'])
    const tone = () => local.tone ?? 'neutral'
    const variant = () => local.variant ?? 'soft'

    return (
        <button
            {...rest}
            type={local.type ?? 'button'}
            disabled={local.disabled || local.unused}
            class={mergeClasses(
                'flex items-center justify-center gap-2 rounded-md border border-transparent px-3 py-[5px] text-xs outline-none focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/40',
                'disabled:opacity-60',
                local.size && sizeClass[local.size],
                variantClass[variant()][tone()],
                toneFocusClass[tone()],
                local.classes?.root,
                local.class,
                local.unused && ['border-solid border-line-subtle bg-disabled text-fg-muted hover:bg-disabled disabled:opacity-100', theme.field.unused],
            )}
        >
            {local.children}
        </button>
    )
}
