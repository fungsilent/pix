import { FlagTriangleRight, HeartX } from 'lucide-solid'

import { Button } from '#/components/base/Button'
import { theme } from '#/lib/theme'
import { mergeClasses } from '#/utils/style'

import type { TaskApi } from '@pix/shared'
import type { JSX } from 'solid-js'

/* MARK: TaskFlagControls */

type TaskFlagControlsProps = {
    pin: boolean
    discard: boolean
    pending: boolean
    onChange: (flag: TaskApi.TaskFlag | null) => void
    compact?: boolean
    /* 定位由載體決定：卡片掛在 ID 行右端，列放在名稱行右側 */
    class?: string
}

export function TaskFlagControls(props: TaskFlagControlsProps) {
    return (
        <div
            class={mergeClasses(
                'absolute flex opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 touch:opacity-100',
                props.class,
            )}
        >
            <TaskFlagButton
                active={props.pin}
                pending={props.pending}
                activeClass={theme.taskFlag.pin.active}
                compact={props.compact}
                onClick={() => props.onChange(props.pin ? null : 'pin')}
            >
                <FlagTriangleRight
                    size={14}
                    strokeWidth={1.8}
                />
            </TaskFlagButton>
            <TaskFlagButton
                active={props.discard}
                pending={props.pending}
                activeClass={theme.taskFlag.discard.active}
                compact={props.compact}
                onClick={() => props.onChange(props.discard ? null : 'discard')}
            >
                <HeartX
                    size={14}
                    strokeWidth={1.8}
                />
            </TaskFlagButton>
        </div>
    )
}

type TaskFlagButtonProps = {
    active: boolean
    pending: boolean
    activeClass: string
    compact: boolean | undefined
    onClick: () => void
    children: JSX.Element
}

function TaskFlagButton(props: TaskFlagButtonProps) {
    return (
        <Button
            variant='ghost'
            data-marquee-control='true'
            disabled={props.pending}
            classes={{
                root: mergeClasses(
                    'shrink-0 rounded-md border-0 p-0',
                    props.compact ? 'size-6' : 'size-7',
                    props.active ? props.activeClass : theme.taskFlag.inactive,
                ),
            }}
            onClick={props.onClick}
        >
            {props.children}
        </Button>
    )
}
