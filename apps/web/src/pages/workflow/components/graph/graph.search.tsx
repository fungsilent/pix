import { closeSearchPanel, findNext, findPrevious, getSearchQuery, SearchQuery, setSearchQuery } from '@codemirror/search'
import { EditorView } from '@codemirror/view'
import clsx from 'clsx'
import { ChevronDown, ChevronUp, X } from 'lucide-solid'
import { createMemo, createSignal } from 'solid-js'
import { render } from 'solid-js/web'

import { t } from '#/lib/i18n'
import { isKey } from '#/lib/interaction'

import type { Panel } from '@codemirror/view'

/* 數到上限就停，大文件每次輸入不必掃完整份 */
const countLimit = 1000

/* 給 @codemirror/search 的 createPanel：浮在編輯區右上角的搜尋列 */
export function createSearchPanel(view: EditorView): Panel {
    const dom = document.createElement('div')
    const [version, setVersion] = createSignal(0)
    let syncQuery = (_query: SearchQuery) => {}
    const dispose = render(() => (
        <GraphSearch
            view={view}
            version={version}
            onQuerySync={sync => { syncQuery = sync }}
        />
    ), dom)

    return {
        dom,
        top: true,
        mount: () => dom.querySelector('input')?.select(),
        update: update => {
            for (const transaction of update.transactions) {
                for (const effect of transaction.effects) {
                    if (effect.is(setSearchQuery)) syncQuery(effect.value)
                }
            }
            if (update.docChanged || update.selectionSet || update.transactions.some(tr => tr.effects.length > 0)) {
                setVersion(value => value + 1)
            }
        },
        destroy: dispose,
    }
}

function GraphSearch(props: { view: EditorView, version: () => number, onQuerySync: (sync: (query: SearchQuery) => void) => void }) {
    const view = props.view
    const initial = getSearchQuery(view.state)
    const [text, setText] = createSignal(initial.search)
    const [caseSensitive, setCaseSensitive] = createSignal(initial.caseSensitive)
    const [regexp, setRegexp] = createSignal(initial.regexp)
    /* 從外面改的 query（例如有選取時再按 Ctrl+F）同步回欄位 */
    props.onQuerySync(query => {
        setText(query.search)
        setCaseSensitive(query.caseSensitive)
        setRegexp(query.regexp)
    })

    /* 輸入時從目前結果的開頭重找，結果才會跟著字一路縮小而不跳走；findNext 會全選輸入框，這裡不能用 */
    const apply = () => {
        const query = new SearchQuery({ search: text(), caseSensitive: caseSensitive(), regexp: regexp() })
        view.dispatch({ effects: setSearchQuery.of(query) })
        if (!query.search || !query.valid) return
        const from = view.state.selection.main.from
        const next = query.getCursor(view.state, from).next()
        const match = next.done ? query.getCursor(view.state).next() : next
        if (match.done) return
        view.dispatch({
            selection: { anchor: match.value.from, head: match.value.to },
            effects: EditorView.scrollIntoView(match.value.from, { y: 'center' }),
        })
    }

    const countText = createMemo(() => {
        props.version()
        const query = getSearchQuery(view.state)
        if (!query.search || !query.valid) return ''
        const selection = view.state.selection.main
        const cursor = query.getCursor(view.state)
        let total = 0
        let current = 0
        for (let match = cursor.next(); !match.done && total < countLimit; match = cursor.next()) {
            total += 1
            if (match.value.from === selection.from && match.value.to === selection.to) current = total
        }
        if (total === 0) return t('workflow.graph.search.none')
        return t('workflow.graph.search.count', { current: current || '-', total: total >= countLimit ? `${countLimit}+` : total })
    })

    const close = () => {
        closeSearchPanel(view)
        view.focus()
    }

    const keyDown = (event: KeyboardEvent) => {
        if (isKey(event, 'Enter')) {
            event.preventDefault()
            if (event.shiftKey) findPrevious(view)
            else findNext(view)
        }
        else if (isKey(event, 'Escape')) {
            event.preventDefault()
            close()
        }
    }

    const toggle = (label: string, title: string, on: () => boolean, set: (value: boolean) => void) => (
        <button
            type='button'
            title={title}
            class={clsx(
                'flex h-5 min-w-5 items-center justify-center rounded-[3px] px-1 font-mono text-[11px] leading-none',
                on() ? 'bg-selected text-fg' : 'text-fg-muted hover:bg-hover',
            )}
            onClick={() => {
                set(!on())
                apply()
            }}
        >
            {label}
        </button>
    )

    const iconButton = (title: string, Icon: typeof X, onClick: () => void) => (
        <button
            type='button'
            title={title}
            class='flex size-6 shrink-0 items-center justify-center rounded-md text-fg-muted hover:bg-hover hover:text-fg'
            onClick={onClick}
        >
            <Icon
                size={14}
                strokeWidth={1.8}
            />
        </button>
    )

    return (
        <div class='flex items-center gap-1 rounded-md border border-line bg-elevated p-1 font-sans shadow-popover'>
            <div class='flex h-6 w-[220px] items-center gap-0.5 rounded-[4px] border border-field-border bg-field pr-0.5 pl-2 focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/40'>
                <input
                    type='text'
                    main-field='true'
                    value={text()}
                    placeholder={t('workflow.graph.search.placeholder')}
                    class='min-w-0 flex-1 bg-transparent text-xs leading-none text-fg outline-none placeholder:text-fg-muted'
                    onInput={event => {
                        setText(event.currentTarget.value)
                        apply()
                    }}
                    onKeyDown={keyDown}
                />
                {toggle('Aa', t('workflow.graph.search.caseSensitive'), caseSensitive, setCaseSensitive)}
                {toggle('.*', t('workflow.graph.search.regexp'), regexp, setRegexp)}
            </div>
            <span class='min-w-[52px] px-1 text-center text-[11px] leading-none text-fg-muted'>
                {countText()}
            </span>
            {iconButton(t('workflow.graph.search.previous'), ChevronUp, () => findPrevious(view))}
            {iconButton(t('workflow.graph.search.next'), ChevronDown, () => findNext(view))}
            {iconButton(t('workflow.graph.search.close'), X, close)}
        </div>
    )
}
