import { Checkbox } from '@ark-ui/solid'
import { Check } from 'lucide-solid'

import { Button } from '#/components/base/Button'
import { t } from '#/lib/i18n'
import { createLocalReferenceImage, isGenerateImageSize } from '#/pages/generate/form'
import { useGenerateSession } from '#/pages/generate/state/session'
import { copyFromGraph, toGenerateDraft } from '#/pages/metadata/metadata.mapping'
import { useMetadataSession } from '#/pages/metadata/state/session'
import { useNavigateToRoute } from '#/routes'
import { mergeClasses } from '#/utils/style'

/* 結果區工具列的 Use image as reference 與 Copy to Generate；需要 Generate，只在有 Server 時渲染 */
export function MetadataCopyTo() {
    return (
        <>
            <MetadataReferenceCheckbox />
            <MetadataCopyButton />
        </>
    )
}

function createCopyTo() {
    const metadataSession = useMetadataSession()
    const generateSession = useGenerateSession()
    const navigate = useNavigateToRoute()

    const apiEntry = () => metadataSession.state.result?.entries.find(entry => entry.kind === 'prompt' && entry.format === 'api-graph')
    const copyDisabledReason = () => apiEntry() ? undefined : t('metadata.copyTo.unsupported')
    const referenceDisabledReason = () => {
        const graphMissing = copyDisabledReason()
        if (graphMissing) return graphMissing
        if (metadataSession.state.previewFailed) return t('metadata.previewUnavailable')

        const size = metadataSession.state.previewSize
        if (!size) return t('metadata.copyTo.preparingImage')
        if (!isGenerateImageSize(size.width, size.height)) return t('metadata.copyTo.imageSize')
    }
    /* 停用時視為未勾 */
    const useImageAsReference = () => metadataSession.state.useImageAsReference && referenceDisabledReason() === undefined

    const copyTo = () => {
        const entry = apiEntry()
        const file = metadataSession.state.file
        if (!entry || !file) return

        const size = metadataSession.state.previewSize
        const reference = size && useImageAsReference()
            ? createLocalReferenceImage(file, size.width, size.height)
            : undefined
        const { values, defaults } = toGenerateDraft(copyFromGraph(entry), reference)
        generateSession.requestDraft(values, { kind: 'metadata', fileName: file.name, defaults })
        navigate('generate')
    }

    return { copyDisabledReason, referenceDisabledReason, useImageAsReference, copyTo }
}

export function MetadataReferenceCheckbox() {
    const metadataSession = useMetadataSession()
    const copy = createCopyTo()

    return (
        <span title={copy.referenceDisabledReason()}>
            <Checkbox.Root
                checked={copy.useImageAsReference()}
                disabled={copy.referenceDisabledReason() !== undefined}
                class='flex h-7 shrink-0 items-center gap-1.5 rounded-md px-1.5 text-xs text-fg-secondary focus-within:ring-2 focus-within:ring-accent/40 hover:text-fg data-disabled:pointer-events-none data-disabled:text-fg-muted data-disabled:opacity-60'
                onCheckedChange={({ checked }) => metadataSession.setUseImageAsReference(checked === true)}
            >
                <Checkbox.Control class='grid size-3.5 shrink-0 place-items-center rounded-[3px] border border-line bg-surface data-[state=checked]:border-accent data-[state=checked]:bg-accent data-[state=checked]:text-on-stage'>
                    <Checkbox.Indicator>
                        <Check
                            size={10}
                            strokeWidth={3.5}
                        />
                    </Checkbox.Indicator>
                </Checkbox.Control>
                <Checkbox.Label>{t('metadata.copyTo.useReference')}</Checkbox.Label>
                <Checkbox.HiddenInput />
            </Checkbox.Root>
        </span>
    )
}

export function MetadataCopyButton(props: { pill?: boolean }) {
    const copy = createCopyTo()

    return (
        <span title={copy.copyDisabledReason()}>
            <Button
                size='bar'
                variant={props.pill ? 'solid' : 'ghost'}
                tone={props.pill ? 'accent' : 'neutral'}
                disabled={copy.copyDisabledReason() !== undefined}
                classes={{
                    root: mergeClasses(
                        'disabled:pointer-events-none',
                        props.pill
                            ? 'h-8 rounded-full px-5 text-[13px] font-semibold disabled:opacity-60'
                            : 'h-7 px-2.5 text-xs font-medium text-fg-secondary hover:text-fg',
                    ),
                }}
                onClick={copy.copyTo}
            >
                {t('metadata.copyTo.generate')}
            </Button>
        </span>
    )
}
