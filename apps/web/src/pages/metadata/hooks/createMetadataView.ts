import { createSignal } from 'solid-js'

import { t } from '#/lib/i18n'
import { getPlatform } from '#/lib/platform'
import { createTimedValue } from '#/lib/timed-value'
import { createWindowFileDrop } from '#/pages/metadata/hooks/createWindowFileDrop'
import { useMetadataSession } from '#/pages/metadata/state/session'
import { createIssueSource } from '#/store/issue'
import { overlayStore } from '#/store/overlay'

const copiedResetMs = 1500

export function createMetadataView() {
    const metadataSession = useMetadataSession()
    const hasServer = getPlatform().endpoint !== null
    const file = () => metadataSession.state.file
    const result = () => metadataSession.state.result
    const copiedId = createTimedValue<string>(copiedResetMs)
    const [copyFailed, setCopyFailed] = createSignal(false)
    const [tooManyFiles, setTooManyFiles] = createSignal(false)
    let input: HTMLInputElement | undefined

    const resetFeedback = () => {
        copiedId.clear()
        setCopyFailed(false)
        setTooManyFiles(false)
    }

    const clear = () => {
        resetFeedback()
        metadataSession.clear()
    }

    const dimensions = () => {
        const size = metadataSession.state.previewSize
        return size && `${size.width} × ${size.height}`
    }

    const openFiles = (files: FileList | null | undefined) => {
        if (!files || files.length === 0) return
        resetFeedback()
        if (metadataSession.openFiles(files) === 'too-many') setTooManyFiles(true)
    }

    const dragging = createWindowFileDrop(openFiles, () => !overlayStore.isActive())

    const copy = async (id: string, text: string) => {
        const sourceFile = file()
        try {
            await navigator.clipboard.writeText(text)
            if (file() !== sourceFile) return
            setCopyFailed(false)
            copiedId.show(id)
        } catch {
            if (file() === sourceFile) setCopyFailed(true)
        }
    }

    const field = () => t('metadata.title')
    createIssueSource(() => [
        ...(result()?.incomplete
            ? [{ id: 'incomplete', tone: 'warning' as const, field, message: () => t('metadata.incomplete') }]
            : []),
        ...(copyFailed()
            ? [{ id: 'copy-failed', tone: 'warning' as const, field, message: () => t('metadata.copyFailed'), onDismiss: () => setCopyFailed(false) }]
            : []),
        ...(tooManyFiles()
            ? [{ id: 'too-many-files', tone: 'warning' as const, field, message: () => t('metadata.errors.TOO_MANY_FILES'), onDismiss: () => setTooManyFiles(false) }]
            : []),
    ])

    return {
        hasServer,
        dimensions,
        dragging,
        copiedId: copiedId.value,
        copy: (id: string, text: string) => void copy(id, text),
        clear,
        openFiles,
        setInput: (element: HTMLInputElement) => { input = element },
        openPicker: () => input?.click(),
    }
}

export type MetadataView = ReturnType<typeof createMetadataView>
