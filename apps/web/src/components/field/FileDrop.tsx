import { FileUpload } from '@ark-ui/solid'

import { theme } from '#/lib/theme'
import { mergeClasses } from '#/utils/style'

import type { FileUploadFileRejection } from '@ark-ui/solid'
import type { JSX } from 'solid-js'

type FileDropProps = {
    accept: string[]
    children: JSX.Element
    disabled?: boolean
    invalid?: boolean
    unused?: boolean | undefined
    maxFileSize?: number | undefined
    onAccept: (file: File) => void
    onReject: (rejection: FileUploadFileRejection) => void
    classes?: {
        root?: string
        dropzone?: string
    }
}

export function FileDrop(props: FileDropProps) {
    return (
        <FileUpload.Root
            accept={props.accept}
            maxFiles={1}
            maxFileSize={props.maxFileSize}
            disabled={props.disabled || props.unused}
            class={mergeClasses('min-w-0', props.classes?.root)}
            onFileAccept={details => {
                const file = details.files[0]
                if (file) {
                    props.onAccept(file)
                }
            }}
            onFileReject={details => {
                const rejection = details.files[0]
                if (rejection) {
                    props.onReject(rejection)
                }
            }}
        >
            <FileUpload.Dropzone
                class={mergeClasses(
                    'flex flex-col items-center justify-center gap-1.5 rounded-md border border-dashed border-line px-3 py-6 text-center text-fg-muted',
                    !props.unused && (props.invalid
                        ? 'border-danger bg-danger/10 hover:border-danger hover:bg-danger/15'
                        : 'hover:border-line hover:bg-hover'),
                    'data-[dragging]:border-accent data-[dragging]:bg-accent/10',
                    'data-[disabled]:cursor-default data-[disabled]:opacity-50',
                    props.unused && ['border-solid border-line-subtle bg-disabled *:invisible data-[disabled]:opacity-100', theme.field.unused],
                    props.classes?.dropzone,
                )}
            >
                {props.children}
            </FileUpload.Dropzone>
            <FileUpload.HiddenInput />
        </FileUpload.Root>
    )
}
