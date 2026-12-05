import { EditorView } from '@codemirror/view'

import type { Theme } from '#/store/theme'

/* 尺寸沿用 prompt editor：行高 24、行號 gutter 42；field gutter 寬度依最長的綁定標籤 */
const lineHeight = 24
const contentPaddingY = 6
const lineNumberWidth = 42

export function createWorkflowEditorTheme(theme: Theme) {
    return EditorView.theme({
        '&': {
            height: '100%',
            color: 'var(--pix-fg-muted)',
            /* 文字區比其他輸入框暗一階，gutter 再降到 surface，兩區才分得開 */
            backgroundColor: 'var(--pix-elevated)',
            fontSize: '12px',
        },
        '&.cm-focused': {
            outline: 'none',
        },
        '.cm-scroller': {
            overflow: 'auto',
            scrollbarGutter: 'stable',
            fontFamily: 'ui-monospace, "SFMono-Regular", Consolas, monospace',
            lineHeight: `${lineHeight}px`,
        },
        '.cm-content': {
            padding: `${contentPaddingY}px 0`,
            caretColor: 'var(--pix-fg)',
        },
        '.cm-line': {
            boxSizing: 'border-box',
            minHeight: `${lineHeight}px`,
            padding: '0 10px',
        },
        '.cm-cursor, .cm-dropCursor': {
            borderLeftColor: 'var(--pix-fg)',
        },
        '.cm-selectionBackground, &.cm-focused .cm-selectionBackground': {
            backgroundColor: 'color-mix(in srgb, var(--pix-accent) 42%, transparent) !important',
        },
        '.cm-panels.cm-panels-top': {
            position: 'absolute',
            top: '8px',
            right: '20px',
            left: 'auto',
            border: 'none',
            color: 'inherit',
            backgroundColor: 'transparent',
        },
        '.cm-searchMatch': {
            borderRadius: '2px',
            backgroundColor: 'var(--pix-warning-soft)',
        },
        '.cm-searchMatch.cm-searchMatch-selected': {
            backgroundColor: 'color-mix(in srgb, var(--pix-warning) 45%, transparent)',
            outline: '1px solid var(--pix-warning)',
        },
        '.cm-gutters': {
            border: 'none',
            color: 'var(--pix-fg-muted)',
            backgroundColor: 'var(--pix-surface)',
        },
        '.cm-gutter.cm-lineNumbers': {
            boxSizing: 'border-box',
            minWidth: `${lineNumberWidth}px`,
            borderRight: '1px solid var(--pix-line-subtle)',
        },
        '.cm-lineNumbers .cm-gutterElement': {
            boxSizing: 'border-box',
            minWidth: `${lineNumberWidth}px`,
            padding: '0 9px 0 0',
            lineHeight: `${lineHeight}px`,
        },
        '.cm-activeLineGutter': {
            color: 'var(--pix-fg-secondary)',
            backgroundColor: 'transparent',
        },

        '.cm-workflow-field-gutter': {
            boxSizing: 'border-box',
            borderRight: '1px solid var(--pix-line-subtle)',
        },
        '.cm-workflow-field-gutter .cm-gutterElement': {
            boxSizing: 'border-box',
            padding: '0',
        },
        '.cm-workflow-field': {
            display: 'block',
            overflow: 'hidden',
            padding: '0 8px 0 10px',
            color: 'var(--pix-code-string)',
            fontFamily: 'Inter, ui-sans-serif, system-ui, sans-serif',
            fontSize: '11px',
            lineHeight: `${lineHeight}px`,
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
        },
        '.cm-workflow-field-broken': {
            color: 'var(--pix-danger-fg)',
        },

        /* gutter 用文字色、textarea 用底色，綠＝已綁定、紅＝失效 */
        '.cm-line.cm-workflow-bound': {
            backgroundColor: 'var(--pix-workflow-bound-soft)',
        },
        '.cm-line.cm-workflow-broken': {
            backgroundColor: 'var(--pix-workflow-broken-soft)',
        },

        '.cm-workflow-node-id': { color: 'var(--pix-accent-fg)' },
        '.cm-workflow-key': { color: 'var(--pix-fg)' },
        '.cm-workflow-string': { color: 'var(--pix-code-string)' },
        '.cm-workflow-number': { color: 'var(--pix-code-number)' },
        '.cm-workflow-literal': { color: 'var(--pix-code-literal)' },

        '.cm-placeholder': {
            color: 'var(--pix-fg-muted)',
        },
    }, { dark: theme === 'dark' })
}
