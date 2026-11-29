import { FolderOpen, ImagePlus } from 'lucide-solid'
import { Show } from 'solid-js'

import { Callout } from '#/components/base/Callout'
import { StatusMessage } from '#/components/base/StatusMessage'
import { t } from '#/lib/i18n'
import { theme } from '#/lib/theme'
import { MetadataCopyTo } from '#/pages/metadata/components/MetadataCopyTo'
import { MetadataFilePanel } from '#/pages/metadata/components/MetadataFilePanel'
import { MetadataResultPane } from '#/pages/metadata/components/MetadataResultPane'
import { MetadataMobileLayout } from '#/pages/metadata/components/mobile/MetadataMobileLayout'
import { createMetadataView } from '#/pages/metadata/hooks/createMetadataView'
import { useMetadataSession } from '#/pages/metadata/state/session'
import { appStore } from '#/store/app'
import { mergeClasses } from '#/utils/style'

import type { MetadataError } from '#/pages/metadata/state/session'

const acceptedFiles = 'image/png,image/jpeg,.png,.jpg,.jpeg'

/*
 * 桌面 App 式的工作區：左側檔案面板＋右側分頁結果，尚未開檔時整區是開啟畫面。
 * 檔案可以從開檔鈕選，或拖進視窗任何位置；全部在本機讀取。
 */
export function MetadataPage() {
    const metadataSession = useMetadataSession()
    const view = createMetadataView()
    const result = () => metadataSession.state.result

    return (
        <section
            class='relative flex min-h-0 flex-1'
            classList={{ 'gap-1': !appStore.state.mobile, 'flex-col': appStore.state.mobile }}
        >
            <input
                ref={view.setInput}
                type='file'
                accept={acceptedFiles}
                class='hidden'
                onChange={event => {
                    view.openFiles(event.currentTarget.files)
                    event.currentTarget.value = ''
                }}
            />

            {/* keyed：換檔時重建，群組與 Raw 的展開狀態回到預設 */}
            <Show
                when={metadataSession.state.file}
                keyed
                fallback={(
                    <OpeningScreen
                        dragging={view.dragging()}
                        error={metadataSession.state.error}
                        failedName={metadataSession.state.failedName}
                        onChoose={view.openPicker}
                    />
                )}
            >
                {selected => (
                    <>
                        <Show
                            when={!appStore.state.mobile}
                            fallback={(
                                <MetadataMobileLayout
                                    view={view}
                                    file={selected}
                                />
                            )}
                        >
                            <MetadataFilePanel
                                file={selected}
                                mime={result()?.mime}
                                loading={metadataSession.state.loading}
                                previewUrl={metadataSession.state.previewUrl}
                                previewFailed={metadataSession.state.previewFailed}
                                previewSize={metadataSession.state.previewSize}
                                dimensions={view.dimensions()}
                                onOpen={view.openPicker}
                                onClear={view.clear}
                            />
                            <MetadataResultPane
                                tab={metadataSession.state.activeTab}
                                entries={result()?.entries ?? []}
                                loading={metadataSession.state.loading}
                                copiedId={view.copiedId()}
                                onTabChange={metadataSession.setTab}
                                onCopy={view.copy}
                                actions={view.hasServer ? <MetadataCopyTo /> : undefined}
                            />
                        </Show>
                        <Show when={view.dragging()}>
                            <DropFrame />
                        </Show>
                    </>
                )}
            </Show>
        </section>
    )
}

/* MARK: OpeningScreen */
type OpeningScreenProps = {
    dragging: boolean
    error: MetadataError | undefined
    failedName: string | undefined
    onChoose: () => void
}

function OpeningScreen(props: OpeningScreenProps) {
    return (
        <div class={mergeClasses(theme.card, 'relative flex min-w-0 flex-1 items-center justify-center bg-surface px-4')}>
            <Show when={props.dragging}>
                <DropFrame />
            </Show>
            <div class='relative flex max-w-[320px] flex-col items-center gap-3 text-center'>
                <StatusMessage
                    kind='empty'
                    title={props.dragging ? t('metadata.dropTitle') : t('metadata.openTitle')}
                    message={props.dragging ? t('metadata.dropMessage') : t('metadata.openMessage')}
                    icon={(
                        <ImagePlus
                            size={21}
                            strokeWidth={1.5}
                        />
                    )}
                    {...(props.dragging
                        ? {}
                        : {
                            action: {
                                label: t('metadata.choose'),
                                icon: (
                                    <FolderOpen
                                        size={14}
                                        strokeWidth={1.8}
                                    />
                                ),
                                onClick: props.onChoose,
                            },
                        })}
                    classes={{ root: 'max-w-[320px]' }}
                />
                <Show when={!props.dragging && props.error}>
                    {code => (
                        <Callout
                            title={props.failedName && code() !== 'WORKER_FAILED' ? t('metadata.cantRead', { name: props.failedName }) : undefined}
                            class='mt-2 w-full'
                        >
                            {t(`metadata.errors.${code()}`)}
                        </Callout>
                    )}
                </Show>
            </div>
        </div>
    )
}

/* 手機版整頁捲動，接收框固定在視窗內 */
function DropFrame() {
    return <div class={mergeClasses('pointer-events-none absolute inset-3 z-20 rounded-lg border-2 border-dashed border-accent bg-accent/10', appStore.state.mobile && 'fixed top-12 z-40')} />
}
