import { ImageOff } from 'lucide-solid'
import { createEffect, createSignal, For, Show } from 'solid-js'

import { StatusMessage } from '#/components/base/StatusMessage'
import { resolveImageUrl } from '#/data/image/image.api'
import { t } from '#/lib/i18n'
import { mergeClasses } from '#/utils/style'

import type { createImageZoom, Offset, Size } from '#/lib/image-zoom'

export type ViewerImage = {
    url: string
    width: number
    height: number
}

type Zoom = ReturnType<typeof createImageZoom>

type ZoomStageProps = {
    images: ViewerImage[]
    selectedIndex: number
    zoom: Zoom
    onClick: (event: MouseEvent) => void
}

export function ZoomStage(props: ZoomStageProps) {
    const image = () => props.images[props.selectedIndex] ?? props.images[0]
    const [failedUrls, setFailedUrls] = createSignal(new Set<string>())

    createEffect(() => {
        const selected = image()
        if (!selected) {
            return
        }

        props.zoom.setNatural({
            height: selected.height,
            width: selected.width,
        })
        props.zoom.clampOffset()
    })

    return (
        <div
            ref={props.zoom.setViewportRef}
            class='relative flex min-h-0 w-full flex-1 touch-none items-center justify-center overflow-hidden'
            onClick={props.onClick}
            onPointerDown={props.zoom.onPinchDown}
            onPointerMove={props.zoom.onPinchMove}
            onPointerUp={props.zoom.onPinchUp}
            onPointerCancel={props.zoom.onPinchUp}
            onDblClick={event => {
                event.preventDefault()
                props.zoom.toggleActualSize()
            }}
            onWheel={props.zoom.onWheel}
        >
            <For each={props.images}>
                {(source, index) => (
                    <img
                        class={mergeClasses(
                            'absolute max-w-none touch-none select-none',
                            index() === props.selectedIndex && !failedUrls().has(source.url)
                                ? 'opacity-100'
                                : 'pointer-events-none opacity-0',
                            index() === props.selectedIndex && props.zoom.overflows()
                                ? (props.zoom.dragging() ? 'cursor-grabbing' : 'cursor-grab')
                                : 'cursor-default',
                        )}
                        style={{
                            height: props.zoom.scaled().height ? `${props.zoom.scaled().height}px` : 'auto',
                            translate: `${props.zoom.offset().x}px ${props.zoom.offset().y}px`,
                            width: props.zoom.scaled().width ? `${props.zoom.scaled().width}px` : 'auto',
                        }}
                        src={resolveImageUrl(source.url)}
                        alt={index() === props.selectedIndex ? t('viewer.previewAlt') : ''}
                        draggable={false}
                        onPointerCancel={props.zoom.endDrag}
                        onPointerDown={props.zoom.onPointerDown}
                        onPointerMove={props.zoom.onPointerMove}
                        onPointerUp={props.zoom.endDrag}
                        onError={() => setFailedUrls(current => new Set([...current, source.url]))}
                    />
                )}
            </For>

            <Show when={image() && failedUrls().has(image()!.url)}>
                <div class='absolute inset-0 grid place-items-center px-4'>
                    <StatusMessage
                        kind='empty'
                        message={t('image.unavailable')}
                        icon={(
                            <ImageOff
                                size={21}
                                strokeWidth={1.5}
                            />
                        )}
                        classes={{ icon: 'border-stage-line bg-stage-control text-stage-overlay-text', message: 'text-stage-overlay-text' }}
                    />
                </div>
            </Show>

            <Show when={props.zoom.overflows() && image() && !failedUrls().has(image()!.url)}>
                <Minimap
                    offset={props.zoom.offset()}
                    scaled={props.zoom.scaled()}
                    source={resolveImageUrl(image()?.url ?? '')}
                    viewport={props.zoom.viewport()}
                    onMove={props.zoom.moveTo}
                />
            </Show>
        </div>
    )
}

type MinimapProps = {
    offset: Offset
    scaled: Size
    source: string
    viewport: Size
    onMove: (offset: Offset) => void
}

const minimapLongSide = 96

function Minimap(props: MinimapProps) {
    const box = () => {
        const ratio = props.scaled.width / props.scaled.height

        return {
            height: ratio >= 1 ? minimapLongSide / ratio : minimapLongSide,
            width: ratio >= 1 ? minimapLongSide : minimapLongSide * ratio,
        }
    }

    const moveTo = (event: PointerEvent) => {
        if (!(event.currentTarget instanceof HTMLElement)) {
            return
        }

        const rect = event.currentTarget.getBoundingClientRect()
        const ratioX = (event.clientX - rect.left) / rect.width
        const ratioY = (event.clientY - rect.top) / rect.height

        props.onMove({
            x: -(ratioX - 0.5) * props.scaled.width,
            y: -(ratioY - 0.5) * props.scaled.height,
        })
    }

    const frame = () => {
        const size = box()
        const visibleWidth = Math.min(1, props.viewport.width / props.scaled.width)
        const visibleHeight = Math.min(1, props.viewport.height / props.scaled.height)
        const centerX = 0.5 - props.offset.x / props.scaled.width
        const centerY = 0.5 - props.offset.y / props.scaled.height

        return {
            height: size.height * visibleHeight,
            left: size.width * (centerX - visibleWidth / 2),
            top: size.height * (centerY - visibleHeight / 2),
            width: size.width * visibleWidth,
        }
    }

    return (
        <div
            class='absolute bottom-4 right-4 overflow-hidden rounded-md border border-stage-line bg-stage-overlay-muted backdrop-blur-[8px] touch:hidden'
            style={{ height: `${box().height}px`, width: `${box().width}px` }}
        >
            <div
                class='relative h-full w-full cursor-crosshair select-none touch-none'
                onDblClick={event => event.preventDefault()}
                onPointerDown={event => {
                    event.preventDefault()
                    event.stopPropagation()
                    event.currentTarget.setPointerCapture(event.pointerId)
                    moveTo(event)
                }}
                onPointerMove={event => {
                    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
                        moveTo(event)
                    }
                }}
            >
                <img
                    class='pointer-events-none h-full w-full object-fill opacity-70'
                    src={props.source}
                    alt=''
                    draggable={false}
                />
                <div
                    class='pointer-events-none absolute border border-on-stage/80 bg-on-stage/10'
                    style={{
                        height: `${frame().height}px`,
                        left: `${frame().left}px`,
                        top: `${frame().top}px`,
                        width: `${frame().width}px`,
                    }}
                />
            </div>
        </div>
    )
}
