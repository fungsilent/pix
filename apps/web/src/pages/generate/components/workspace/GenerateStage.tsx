import { createEffect, createMemo, createSignal, on, Show } from 'solid-js'

import { ImageViewer } from '#/components/viewer/ImageViewer'
import { useCompareSession } from '#/pages/compare/state/session'
import { ImageStage } from '#/pages/generate/components/workspace/ImageStage'
import { useGenerateDetail } from '#/pages/generate/state/detail'
import { useGenerateSession } from '#/pages/generate/state/session'
import { overlayStore } from '#/store/overlay'

import type { ImageApi } from '@pix/shared'

type GenerateStageProps = {
    class?: string | undefined
    onSurfaceClick?: (() => void) | undefined
    fit?: { covered: number, peek: number } | undefined
}

export function GenerateStage(props: GenerateStageProps) {
    const generateSession = useGenerateSession()
    const compareSession = useCompareSession()
    const detail = useGenerateDetail()
    const imageTask = () => detail.task() ?? detail.sourceTask()
    const images = createMemo(() => imageTask()?.images ?? [])
    const [expanded, setExpanded] = createSignal(false)
    const status = () => {
        if (images().length > 0) return undefined
        const task = detail.task()
        if (task) return task.status === 'done' ? undefined : task.status
        return detail.draft() ? 'draft' as const : undefined
    }

    createEffect(on(() => imageTask()?.id, () => setExpanded(false)))

    const outputUsage = (image: ImageApi.ImageResource): ImageApi.ImageUsage | null => {
        const task = imageTask()
        const sortIndex = images().findIndex(item => item.id === image.id)
        return task && sortIndex >= 0
            ? { taskId: task.id, taskName: task.name, type: 'output', sortIndex }
            : null
    }

    return (
        <>
            <ImageStage
                images={images()}
                loading={detail.loading()}
                source={detail.task() === undefined && detail.sourceTask() !== undefined}
                status={status()}
                keyboardEnabled={!overlayStore.isActive() && !expanded() && !detail.loading()}
                selectedIndex={detail.imageIndex()}
                inCompare={compareSession.inCompare}
                onToggleCompare={image => {
                    const usage = outputUsage(image)
                    if (usage) compareSession.toggleCompare(image, usage)
                }}
                onExpand={() => {
                    if (images().length > 0) {
                        setExpanded(true)
                    }
                }}
                onSelect={detail.selectImage}
                onUseAsReference={image => generateSession.setReferenceImage({ type: 'asset', image, origin: outputUsage(image), mask: null })}
                onSurfaceClick={props.onSurfaceClick}
                fit={props.fit}
                class={props.class}
            />

            <Show when={expanded()}>
                <ImageViewer
                    images={images()}
                    selectedIndex={detail.imageIndex()}
                    onClose={() => setExpanded(false)}
                    onSelect={detail.selectImage}
                />
            </Show>
        </>
    )
}
