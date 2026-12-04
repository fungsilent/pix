import { Ban, ListOrdered } from 'lucide-solid'
import { createSignal } from 'solid-js'

import { Button } from '#/components/base/Button'
import { DetailTitle } from '#/components/detail/DetailTitle'
import { t } from '#/lib/i18n'
import { theme } from '#/lib/theme'
import { PromptSection } from '#/pages/generate/components/workspace/prompt/PromptSection'
import { useGenerateDetail } from '#/pages/generate/state/detail'
import { useGenerateSession } from '#/pages/generate/state/session'
import { mergeClasses } from '#/utils/style'

export function MobilePrompt() {
    const generateSession = useGenerateSession()
    const detail = useGenerateDetail()
    const gutter = () => generateSession.state.promptGutterVisible
    const [tokenTap, setTokenTap] = createSignal(false)

    return (
        <section class='flex flex-col pb-2'>
            <div class='sticky top-[calc(var(--mobile-header)+var(--mobile-peek))] z-10 flex h-11 shrink-0 items-center bg-surface px-4'>
                <DetailTitle>{t('fields.prompt')}</DetailTitle>
                <Button
                    variant='ghost'
                    title={t('generate.prompt.gutter')}
                    classes={{ root: mergeClasses('ml-1.5 size-7 p-0', gutter() && theme.selected) }}
                    onClick={() => generateSession.togglePromptGutter()}
                >
                    <ListOrdered
                        size={16}
                        strokeWidth={1.8}
                    />
                </Button>
                <Button
                    variant='ghost'
                    title={t('generate.prompt.disableWords')}
                    classes={{ root: mergeClasses('ml-1 size-7 p-0', tokenTap() && theme.selected) }}
                    onClick={() => setTokenTap(on => !on)}
                >
                    <Ban
                        size={16}
                        strokeWidth={1.8}
                    />
                </Button>
            </div>
            <div
                class='flex flex-col'
                inert={!detail.editable()}
            >
                <PromptSection
                    kind='positive'
                    gutter={gutter() && 'compact'}
                    tokenTap={tokenTap()}
                    loading={detail.loading()}
                    class='pb-3'
                />
                <PromptSection
                    kind='negative'
                    gutter={gutter() && 'compact'}
                    tokenTap={tokenTap()}
                    loading={detail.loading()}
                    class='pb-3'
                />
            </div>
        </section>
    )
}
