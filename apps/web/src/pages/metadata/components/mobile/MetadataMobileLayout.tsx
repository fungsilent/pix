import { Expand, FolderOpen, X } from 'lucide-solid'
import { createSignal, Match, Show, Switch } from 'solid-js'

import { Button } from '#/components/base/Button'
import { Loading } from '#/components/base/Loading'
import { StageButton } from '#/components/base/StageControl'
import { MobileSheet } from '#/components/mobile/MobileSheet'
import { ImageViewer } from '#/components/viewer/ImageViewer'
import { t } from '#/lib/i18n'
import { createMobileFit } from '#/lib/mobile-fit'
import { theme } from '#/lib/theme'
import { MetadataCopyButton, MetadataReferenceCheckbox } from '#/pages/metadata/components/MetadataCopyTo'
import { MetadataFileDetails } from '#/pages/metadata/components/MetadataFilePanel'
import { MetadataResultPane } from '#/pages/metadata/components/MetadataResultPane'
import { useMetadataSession } from '#/pages/metadata/state/session'
import { mergeClasses } from '#/utils/style'

import type { MobileFit } from '#/lib/mobile-fit'
import type { MetadataView } from '#/pages/metadata/hooks/createMetadataView'

type MetadataMobileLayoutProps = {
    view: MetadataView
    file: File
}

export function MetadataMobileLayout(props: MetadataMobileLayoutProps) {
    const metadataSession = useMetadataSession()
    const view = props.view

    return (
        <>
            <MobileSheet
                stage={stage => (
                    <MetadataMobileStage
                        class={stage.class}
                        onSurfaceClick={stage.onSurfaceClick}
                        fit={stage.fit}
                    />
                )}
            >
                <div class='flex flex-col gap-3 px-4 pt-3 pb-4'>
                    <MetadataFileDetails
                        file={props.file}
                        mime={metadataSession.state.result?.mime}
                        loading={metadataSession.state.loading}
                        previewFailed={metadataSession.state.previewFailed}
                        dimensions={view.dimensions()}
                    />
                </div>
                <MetadataResultPane
                    bare
                    tab={metadataSession.state.activeTab}
                    entries={metadataSession.state.result?.entries ?? []}
                    loading={metadataSession.state.loading}
                    copiedId={view.copiedId()}
                    onTabChange={metadataSession.setTab}
                    onCopy={view.copy}
                    actions={view.hasServer ? <MetadataReferenceCheckbox /> : undefined}
                />
            </MobileSheet>
            <div class={theme.mobilePill}>
                <Button
                    variant='ghost'
                    classes={{ root: 'size-8 shrink-0 rounded-full p-0 text-fg' }}
                    onClick={view.clear}
                >
                    <X
                        size={16}
                        strokeWidth={1.8}
                    />
                </Button>
                <Button
                    variant='ghost'
                    classes={{ root: 'h-8 gap-1.5 rounded-full px-4 text-[13px] text-fg' }}
                    onClick={view.openPicker}
                >
                    <FolderOpen
                        size={16}
                        strokeWidth={1.8}
                    />
                    {t('metadata.open')}
                </Button>
                <Show when={view.hasServer}>
                    <span class='mx-1 h-5 w-px shrink-0 bg-line' />
                    <MetadataCopyButton pill />
                </Show>
            </div>
        </>
    )
}

type MetadataMobileStageProps = {
    class: string
    onSurfaceClick: (() => void) | undefined
    fit: MobileFit
}

function MetadataMobileStage(props: MetadataMobileStageProps) {
    const metadataSession = useMetadataSession()
    const [expanded, setExpanded] = createSignal(false)
    const shown = () => {
        const state = metadataSession.state
        const url = state.previewUrl
        const size = state.previewSize
        return !state.loading && !state.previewFailed && url && size ? { url, ...size } : undefined
    }
    const mobileFit = createMobileFit({
        fit: () => props.fit,
        aspect: () => {
            const image = shown()
            return image ? image.width / image.height : undefined
        },
        strip: () => false,
    })

    return (
        <>
            <section
                class={mergeClasses(theme.card, 'relative flex flex-col bg-stage', props.class)}
                style={{ height: `${mobileFit.stageHeight()}px` }}
            >
                <div
                    ref={mobileFit.setArea}
                    class='relative flex min-h-0 flex-1 items-center justify-center overflow-hidden'
                    onClick={() => {
                        if (props.onSurfaceClick) props.onSurfaceClick()
                        else if (shown()) setExpanded(true)
                    }}
                >
                    <Switch fallback={<span class='text-xs text-fg-muted'>{t('metadata.previewUnavailable')}</span>}>
                        <Match when={metadataSession.state.loading}>
                            <Loading.Skeleton class='h-full w-full' />
                        </Match>
                        <Match when={shown()}>
                            {image => (
                                <img
                                    class={mobileFit.box() ? 'absolute max-w-none select-none' : 'h-full w-full select-none object-contain'}
                                    style={mobileFit.box()}
                                    src={image().url}
                                    alt={t('metadata.previewAlt')}
                                    draggable={false}
                                />
                            )}
                        </Match>
                    </Switch>
                    <Show when={shown()}>
                        <StageButton
                            title={t('image.viewFull')}
                            classes={{ root: 'absolute right-3 top-3 z-10' }}
                            onClick={event => {
                                event.stopPropagation()
                                setExpanded(true)
                            }}
                        >
                            <Expand
                                size={15}
                                strokeWidth={1.8}
                            />
                        </StageButton>
                    </Show>
                </div>
            </section>

            <Show when={expanded() && shown()}>
                {image => (
                    <ImageViewer
                        images={[image()]}
                        selectedIndex={0}
                        onClose={() => setExpanded(false)}
                        onSelect={() => {}}
                    />
                )}
            </Show>
        </>
    )
}
