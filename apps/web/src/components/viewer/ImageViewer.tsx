import { trapFocus } from '@zag-js/focus-trap'
import { ChevronLeft, ChevronRight, X } from 'lucide-solid'
import { For, onCleanup, onMount, Show } from 'solid-js'
import { Portal } from 'solid-js/web'

import { Button } from '#/components/base/Button'
import { CenteredText } from '#/components/base/CenteredText'
import { StageButton, stageGlass } from '#/components/base/StageControl'
import { ZoomControls } from '#/components/viewer/ZoomControls'
import { ZoomStage } from '#/components/viewer/ZoomStage'
import { resolveImageUrl } from '#/data/image/image.api'
import { createImageZoom } from '#/lib/image-zoom'
import { createHotkeys } from '#/lib/interaction'
import { overlayRoot } from '#/lib/overlay-root'
import { overlayStore } from '#/store/overlay'
import { mergeClasses } from '#/utils/style'

import type { ViewerImage } from '#/components/viewer/ZoomStage'
import type { OverlayId } from '#/store/overlay'
import type { JSX } from 'solid-js'

type ImageViewerProps = {
    images: ViewerImage[]
    selectedIndex: number
    onClose: () => void
    onSelect: (index: number) => void
    footer?: JSX.Element
    status?: JSX.Element
}


export function ImageViewer(props: ImageViewerProps) {
    const zoom = createImageZoom()
    const hasMany = () => props.images.length > 1
    let overlayId: OverlayId | undefined

    const select = (index: number) => {
        props.onSelect(index)
    }

    const selectPrevious = () => {
        if (!hasMany()) return
        select((props.selectedIndex - 1 + props.images.length) % props.images.length)
    }

    const selectNext = () => {
        if (!hasMany()) return
        select((props.selectedIndex + 1) % props.images.length)
    }

    const thumbnails = () => (
        <For each={props.images}>
            {(thumbnail, index) => (
                <Button
                    variant='ghost'
                    classes={{
                        root: mergeClasses(
                            'relative h-full w-auto shrink-0 overflow-hidden rounded-md p-0',
                            index() === props.selectedIndex
                                ? 'opacity-100 ring-2 ring-on-stage'
                                : 'opacity-60 hover:opacity-100',
                        ),
                    }}
                    onClick={() => select(index())}
                >
                    <img
                        class='h-full w-auto object-contain'
                        src={resolveImageUrl(thumbnail.url)}
                        alt=''
                    />
                </Button>
            )}
        </For>
    )

    const closeOnBackdrop = (event: MouseEvent) => {
        if (zoom.consumeDrag()) {
            return
        }

        if (event.target === event.currentTarget) {
            props.onClose()
        }
    }

    const isTop = () => overlayId !== undefined && overlayStore.isTop(overlayId)

    let root: HTMLDivElement | undefined
    let releaseFocus: (() => void) | undefined

    onMount(() => {
        overlayId = overlayStore.open()
        releaseFocus = trapFocus(() => root ?? null)
    })
    const viewerKey = { modifiers: 'any', allowInEditable: true, preventDefault: true } as const
    createHotkeys([
        { ...viewerKey, key: 'Escape', onPress: () => props.onClose() },
        { ...viewerKey, key: 'ArrowLeft', onPress: selectPrevious },
        { ...viewerKey, key: 'ArrowRight', onPress: selectNext },
    ], isTop, { capture: true })

    onCleanup(() => {
        releaseFocus?.()
        if (overlayId) {
            overlayStore.close(overlayId)
        }
    })

    return (
        <Portal mount={overlayRoot()}>
            <div
                ref={element => { root = element }}
                class='backdrop pointer-events-auto absolute inset-0 z-50 flex select-none flex-col items-center justify-center bg-backdrop backdrop-blur-[6px]'
                onClick={closeOnBackdrop}
            >
                <Show when={hasMany()}>
                    <CenteredText
                        classes={{
                            root: mergeClasses('absolute left-6 top-6 z-10 rounded-md px-2.5 py-1 text-xs tabular-nums touch:left-3 touch:top-4 touch:h-6 touch:px-2 touch:py-0', stageGlass),
                        }}
                    >
                        {`${props.selectedIndex + 1} / ${props.images.length}`}
                    </CenteredText>
                </Show>

                <div class='absolute right-6 top-6 z-10 flex items-center gap-2 touch:right-3 touch:top-3'>
                    <StageButton onClick={() => props.onClose()}>
                        <X
                            size={16}
                            strokeWidth={1.8}
                        />
                    </StageButton>
                </div>

                <Show when={hasMany()}>
                    <StageButton
                        classes={{ root: 'absolute left-6 top-1/2 z-10 -translate-y-1/2 touch:left-3' }}
                        onClick={selectPrevious}
                    >
                        <ChevronLeft
                            size={20}
                            strokeWidth={1.8}
                        />
                    </StageButton>
                    <StageButton
                        classes={{ root: 'absolute right-6 top-1/2 z-10 -translate-y-1/2 touch:right-3' }}
                        onClick={selectNext}
                    >
                        <ChevronRight
                            size={20}
                            strokeWidth={1.8}
                        />
                    </StageButton>
                </Show>

                <Show
                    when={!props.status}
                    fallback={(
                        <div class='flex min-h-0 w-full flex-1 items-center justify-center px-4'>
                            {props.status}
                        </div>
                    )}
                >
                    <ZoomStage
                        images={props.images}
                        selectedIndex={props.selectedIndex}
                        zoom={zoom}
                        onClick={closeOnBackdrop}
                    />

                    {/* 滑鼠移到下方才浮出，任何倍率都在；觸控沒有 hover，縮圖列不放、footer 常駐 */}
                    <Show when={props.footer || hasMany()}>
                        {/* 寬度讓開左下的 zoom-controls，否則透明的 hover 區會蓋住它 */}
                        <div class='absolute bottom-3 left-1/2 z-10 flex max-w-[calc(100%-28rem)] -translate-x-1/2 flex-col items-center gap-2 pt-6 opacity-0 transition-opacity hover:opacity-100 focus-within:opacity-100 touch:pt-0 touch:opacity-100'>
                            {props.footer}
                            <Show when={hasMany()}>
                                <div class={mergeClasses('flex h-20 max-w-full items-center justify-center-safe gap-2 overflow-x-auto rounded-lg p-2 touch:hidden', stageGlass)}>
                                    {thumbnails()}
                                </div>
                            </Show>
                        </div>
                    </Show>

                    <div class='contents touch:hidden'>
                        <ZoomControls zoom={zoom} />
                    </div>
                </Show>
            </div>
        </Portal>
    )
}
