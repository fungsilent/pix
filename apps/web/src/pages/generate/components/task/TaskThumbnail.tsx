import { Clock, Image as ImageIcon, ImageOff, LoaderCircle } from 'lucide-solid'
import { Match, Switch } from 'solid-js'

import { resolveImageUrl } from '#/data/image/image.api'
import { t } from '#/lib/i18n'
import { mergeClasses } from '#/utils/style'

import type { TaskApi } from '@silent-pix/shared'
import type { JSX } from 'solid-js'

type TaskPlaceholderMeta = {
    class: string
    label: () => string
}

type TaskThumbnailClasses = {
    root?: string
    image?: string
    placeholder?: string
    icon?: string
}

type TaskThumbnailProps = {
    thumbnail: string | undefined
    status: TaskApi.TaskStatus
    alt: string
    classes?: TaskThumbnailClasses
    placeholderIconSize?: number
    children?: JSX.Element
}

export type TaskPendingStatus = Exclude<TaskApi.TaskStatus, 'done'>

export const taskStatusTone: Record<TaskPendingStatus, { gradient: string, border: string, iconBox: string, text: string }> = {
    queued: {
        gradient: 'bg-gradient-to-br from-warning/[0.14] to-warning/[0.04]',
        border: 'border-warning/15',
        iconBox: 'border-warning/25 bg-warning-soft',
        text: 'text-warning-fg',
    },
    running: {
        gradient: 'bg-gradient-to-br from-info/[0.14] to-info/[0.04]',
        border: 'border-info/15',
        iconBox: 'border-info/25 bg-info-soft',
        text: 'text-info-fg',
    },
    failed: {
        gradient: 'bg-gradient-to-br from-danger/[0.14] to-danger/[0.04]',
        border: 'border-danger/15',
        iconBox: 'border-danger/25 bg-danger-soft',
        text: 'text-danger-fg',
    },
}

const placeholderMap: Record<TaskApi.TaskStatus, TaskPlaceholderMeta> = {
    done: {
        class: 'border-line-subtle bg-elevated text-fg-muted',
        label: () => t('task.thumbnail.none'),
    },
    queued: {
        class: mergeClasses(taskStatusTone.queued.border, taskStatusTone.queued.gradient, taskStatusTone.queued.text),
        label: () => t('task.thumbnail.queued'),
    },
    running: {
        class: mergeClasses(taskStatusTone.running.border, taskStatusTone.running.gradient, taskStatusTone.running.text),
        label: () => t('task.thumbnail.running'),
    },
    failed: {
        class: mergeClasses(taskStatusTone.failed.border, taskStatusTone.failed.gradient, taskStatusTone.failed.text),
        label: () => t('task.thumbnail.failed'),
    },
}

export function TaskThumbnail(props: TaskThumbnailProps) {
    const placeholder = () => placeholderMap[props.status]

    return (
        <div
            class={mergeClasses(
                'relative overflow-hidden rounded-md border',
                props.thumbnail
                    ? 'border-line-subtle bg-elevated'
                    : placeholder().class,
                props.classes?.root,
            )}
        >
            {props.thumbnail
                ? (
                    <img
                        class={mergeClasses('size-full object-cover', props.classes?.image)}
                        src={resolveImageUrl(props.thumbnail)}
                        alt={props.alt}
                        draggable={false}
                    />
                )
                : (
                    <div
                        class={mergeClasses(
                            'flex size-full items-center justify-center',
                            props.classes?.placeholder,
                        )}
                    >
                        <TaskPlaceholderIcon
                            status={props.status}
                            class={props.classes?.icon ?? ''}
                            size={props.placeholderIconSize ?? 22}
                        />
                    </div>
                )}
            {props.children}
        </div>
    )
}

type TaskPlaceholderIconProps = {
    status: TaskApi.TaskStatus
    class: string
    size: number
}

export function TaskPlaceholderIcon(props: TaskPlaceholderIconProps) {
    const iconProps = () => ({
        class: props.class,
        size: props.size,
        strokeWidth: 1.6,
    })

    return (
        <Switch>
            <Match when={props.status === 'queued'}><Clock {...iconProps()} /></Match>
            <Match when={props.status === 'running'}><LoaderCircle {...iconProps()} /></Match>
            <Match when={props.status === 'failed'}><ImageOff {...iconProps()} /></Match>
            <Match when={props.status === 'done'}><ImageIcon {...iconProps()} /></Match>
        </Switch>
    )
}
