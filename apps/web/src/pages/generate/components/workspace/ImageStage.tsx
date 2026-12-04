import { ChevronLeft, ChevronRight, Columns2, Expand, Image as ImageIcon, ImagePlus, Pencil } from 'lucide-solid'
import { For, Show } from 'solid-js'

import { Button } from '#/components/base/Button'
import { Loading } from '#/components/base/Loading'
import { StageButton, stageGlass } from '#/components/base/StageControl'
import { StatusMessage } from '#/components/base/StatusMessage'
import { resolveImageUrl } from '#/data/image/image.api'
import { t } from '#/lib/i18n'
import { createHotkeys } from '#/lib/interaction'
import { createMobileFit } from '#/lib/mobile-fit'
import { theme } from '#/lib/theme'
import { TaskPlaceholderIcon, taskStatusTone } from '#/pages/generate/components/task/TaskThumbnail'
import { mergeClasses } from '#/utils/style'

import type { ImageApi } from '@pix/shared'
import type { MobileFit } from '#/lib/mobile-fit'
import type { TaskPendingStatus } from '#/pages/generate/components/task/TaskThumbnail'

type ImageStageProps = {
    images: ImageApi.ImageResource[]
    keyboardEnabled: boolean
    loading: boolean
    source?: boolean
    status?: StageStatusKind | undefined
    selectedIndex: number
    inCompare: (imageId: string) => boolean
    onToggleCompare: (image: ImageApi.ImageResource) => void
    onExpand: () => void
    onSurfaceClick?: (() => void) | undefined
    onSelect: (index: number) => void
    onUseAsReference: (image: ImageApi.ImageResource) => void
    class?: string | undefined
    fit?: MobileFit | undefined
}


export function ImageStage(props: ImageStageProps) {
    const selectedImage = () => props.images[props.selectedIndex] ?? props.images[0]
    const hasMany = () => props.images.length > 1
    const selectedInCompare = () => {
        const image = selectedImage()
        return image !== undefined && props.inCompare(image.id)
    }

    const mobileFit = createMobileFit({
        fit: () => props.fit,
        aspect: () => {
            const image = selectedImage()
            return image ? image.width / image.height : undefined
        },
        strip: hasMany,
    })

    const selectPrevious = () => {
        if (props.images.length === 0) {
            return
        }

        props.onSelect((props.selectedIndex - 1 + props.images.length) % props.images.length)
    }
    const selectNext = () => {
        if (props.images.length === 0) {
            return
        }

        props.onSelect((props.selectedIndex + 1) % props.images.length)
    }

    createHotkeys([
        { key: 'ArrowLeft', modifiers: 'any', preventDefault: true, onPress: selectPrevious },
        { key: 'ArrowRight', modifiers: 'any', preventDefault: true, onPress: selectNext },
    ], () => props.keyboardEnabled && props.images.length >= 2)

    return (
        <section
            class={mergeClasses(
                theme.card, 'relative flex min-h-[240px] flex-1 flex-col',
                selectedImage() ? 'bg-stage' : 'bg-stage-empty',
                props.class,
            )}
            style={props.fit ? { height: `${mobileFit.stageHeight()}px` } : undefined}
            inert={props.loading}
        >
            <div
                ref={mobileFit.setArea}
                class='relative flex min-h-0 flex-1 items-center justify-center overflow-hidden'
                onClick={event => {
                    const onImage = event.target instanceof HTMLImageElement
                    if (event.target !== event.currentTarget && !onImage) return
                    if (props.onSurfaceClick) props.onSurfaceClick()
                    else if (onImage) props.onExpand()
                }}
            >
                <Show
                    when={selectedImage()}
                    fallback={(
                        <Show when={!props.loading}>
                            <Show
                                when={props.status}
                                fallback={(
                                    <StatusMessage
                                        kind='empty'
                                        title={t('generate.noImage')}
                                        icon={(
                                            <ImageIcon
                                                size={21}
                                                strokeWidth={1.5}
                                            />
                                        )}
                                    />
                                )}
                            >
                                {status => (
                                    <StageStatus
                                        status={status()}
                                        visible={mobileFit.visible()}
                                    />
                                )}
                            </Show>
                        </Show>
                    )}
                >
                    {image => (
                        <img
                            class={mobileFit.box() ? 'absolute max-w-none' : 'h-full w-full object-contain'}
                            style={mobileFit.box()}
                            src={resolveImageUrl(image().url)}
                            alt={t('generate.previewAlt')}
                        />
                    )}
                </Show>

                <Show when={props.source && selectedImage()}>
                    <span class={mergeClasses('absolute left-3 top-3 flex h-6 items-center rounded-md px-2 text-[11px] font-medium leading-none', stageGlass)}>
                        {t('generate.sourceImages')}
                    </span>
                </Show>

                <Loading.Hide
                    class='absolute right-3 top-3 flex gap-2'
                    loading={() => props.loading}
                >
                    <StageButton
                        title={t('image.viewFull')}
                        onClick={props.onExpand}
                    >
                        <Expand
                            size={15}
                            strokeWidth={1.8}
                        />
                    </StageButton>
                    <StageButton
                        title={selectedInCompare() ? t('image.removeFromCompare') : t('image.addOneToCompare')}
                        classes={{ root: selectedInCompare() ? 'border-transparent bg-accent text-accent-fg hover:bg-accent-hover' : '' }}
                        onClick={() => {
                            const image = selectedImage()
                            if (image) {
                                props.onToggleCompare(image)
                            }
                        }}
                    >
                        <Columns2
                            size={15}
                            strokeWidth={1.8}
                        />
                    </StageButton>
                    <StageButton
                        title={t('image.useAsReference')}
                        onClick={() => {
                            const image = selectedImage()
                            if (image) {
                                props.onUseAsReference(image)
                            }
                        }}
                    >
                        <ImagePlus
                            size={15}
                            strokeWidth={1.8}
                        />
                    </StageButton>
                </Loading.Hide>

                <Show when={hasMany()}>
                    <StageButton
                        classes={{ root: 'absolute left-3 top-1/2 -translate-y-1/2' }}
                        onClick={selectPrevious}
                    >
                        <ChevronLeft
                            size={18}
                            strokeWidth={1.8}
                        />
                    </StageButton>
                    <StageButton
                        classes={{ root: 'absolute right-3 top-1/2 -translate-y-1/2' }}
                        onClick={selectNext}
                    >
                        <ChevronRight
                            size={18}
                            strokeWidth={1.8}
                        />
                    </StageButton>
                </Show>
            </div>

            <Show when={hasMany()}>
                <div class='relative h-20 shrink-0 border-t border-stage-line-subtle bg-stage-strip'>
                    <div class='scrollbar-hidden flex h-full items-center justify-center-safe gap-2 overflow-x-auto p-2'>
                        <For each={props.images}>
                            {(image, index) => (
                                <Button
                                    variant='ghost'
                                    classes={{
                                        root: mergeClasses(
                                            'h-full w-auto shrink-0 overflow-hidden rounded-md p-0',
                                            index() === props.selectedIndex
                                                ? 'opacity-100 ring-2 ring-stage-fg'
                                                : 'opacity-60 hover:opacity-100',
                                        ),
                                    }}
                                    onClick={() => props.onSelect(index())}
                                >
                                    <img
                                        class='h-full w-auto object-contain'
                                        src={resolveImageUrl(image.url)}
                                        alt=''
                                    />
                                </Button>
                            )}
                        </For>
                    </div>
                    <span class='pointer-events-none absolute right-[18px] top-1/2 -translate-y-1/2 text-xs text-stage-fg/75 tabular-nums'>
                        {props.selectedIndex + 1} / {props.images.length}
                    </span>
                </div>
            </Show>
        </section>
    )
}

type StageStatusKind = TaskPendingStatus | 'draft'

type StageStatusProps = {
    status: StageStatusKind
    visible: number | undefined
}

const statusFade = { from: 140, to: 100 }
const draftTone = { gradient: '', iconBox: 'border-dashed border-line bg-elevated', text: 'text-fg-muted' }

function StageStatusIcon(props: { status: StageStatusKind, size: number }) {
    return (
        <Show
            when={props.status !== 'draft' && props.status}
            fallback={(
                <Pencil
                    size={props.size}
                    strokeWidth={1.6}
                />
            )}
        >
            {status => (
                <TaskPlaceholderIcon
                    status={status()}
                    class=''
                    size={props.size}
                />
            )}
        </Show>
    )
}

function StageStatus(props: StageStatusProps) {
    const tone = () => props.status === 'draft' ? draftTone : taskStatusTone[props.status]
    const label = () => props.status === 'draft' ? t('task.draft') : t(`task.status.${props.status}`)
    /* 1 = 置中、0 = 單行；桌面沒有 visible，一直置中 */
    const centered = () => props.visible === undefined
        ? 1
        : Math.min(1, Math.max(0, (props.visible - statusFade.to) / (statusFade.from - statusFade.to)))

    return (
        <>
            <div class={mergeClasses('pointer-events-none absolute inset-0', tone().gradient)} />
            <Show when={centered() > 0}>
                <div
                    class='pointer-events-none absolute inset-x-0 top-0 flex h-full items-center justify-center'
                    style={{
                        'height': props.visible === undefined ? undefined : `${props.visible}px`,
                        'opacity': centered(),
                    }}
                >
                    <StatusMessage
                        kind='empty'
                        title={label()}
                        icon={(
                            <StageStatusIcon
                                status={props.status}
                                size={22}
                            />
                        )}
                        classes={{ icon: mergeClasses(tone().iconBox, tone().text) }}
                    />
                </div>
            </Show>
            <Show when={centered() < 1}>
                <div
                    class={mergeClasses('pointer-events-none absolute left-3 top-4 flex h-6 items-center gap-2', tone().text)}
                    style={{ opacity: 1 - centered() }}
                >
                    <StageStatusIcon
                        status={props.status}
                        size={16}
                    />
                    <span class='text-xs font-medium text-fg'>{label()}</span>
                </div>
            </Show>
        </>
    )
}
