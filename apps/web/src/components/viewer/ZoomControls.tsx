import { Minus, Plus } from 'lucide-solid'
import { createSignal, Show } from 'solid-js'

import { StageBar } from '#/components/base/StageControl'
import { t } from '#/lib/i18n'
import { isKey } from '#/lib/interaction'

import type { createImageZoom } from '#/lib/image-zoom'

type Zoom = ReturnType<typeof createImageZoom>

type ZoomControlsProps = {
    zoom: Zoom
}

export function ZoomControls(props: ZoomControlsProps) {
    const [editingZoom, setEditingZoom] = createSignal(false)

    return (
        <StageBar class='absolute bottom-6 left-6'>
            <StageBar.Button
                disabled={!props.zoom.canZoomOut()}
                onClick={props.zoom.zoomOut}
            >
                <Minus
                    size={15}
                    strokeWidth={1.8}
                />
            </StageBar.Button>

            <Show
                when={editingZoom()}
                fallback={(
                    <StageBar.Button
                        classes={{ root: 'w-[54px] tabular-nums' }}
                        onClick={() => setEditingZoom(true)}
                    >
                        {props.zoom.isFit() ? t('viewer.fit') : `${Math.round(props.zoom.percent())}%`}
                    </StageBar.Button>
                )}
            >
                <input
                    class='h-7 w-[54px] rounded bg-stage-control-hover text-center text-xs tabular-nums text-on-stage outline-none'
                    type='text'
                    autofocus
                    value={Math.round(props.zoom.percent())}
                    onBlur={() => setEditingZoom(false)}
                    onChange={event => {
                        const value = Number(event.currentTarget.value.replace('%', ''))
                        if (Number.isFinite(value) && value > 0) {
                            props.zoom.requestPercent(value)
                        }
                        setEditingZoom(false)
                    }}
                    onKeyDown={event => {
                        if (isKey(event, 'Escape')) setEditingZoom(false)
                    }}
                />
            </Show>

            <StageBar.Button
                disabled={!props.zoom.canZoomIn()}
                onClick={props.zoom.zoomIn}
            >
                <Plus
                    size={15}
                    strokeWidth={1.8}
                />
            </StageBar.Button>

            <StageBar.Separator />

            <StageBar.Button
                classes={{ root: 'w-auto px-2' }}
                onClick={props.zoom.toggleActualSize}
            >
                1:1
            </StageBar.Button>
        </StageBar>
    )
}
