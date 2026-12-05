import { RangeSet, StateEffect, StateField } from '@codemirror/state'
import { Decoration, EditorView, gutter, GutterMarker, layer, lineNumberMarkers, lineNumbers, ViewPlugin } from '@codemirror/view'

import { t } from '#/lib/i18n'
import { isKey } from '#/lib/interaction'
import { createGroup, lineRange, removeGroupBoundary, renameGroup, toggleGroup } from '#/pages/generate/components/workspace/prompt/prompt.command'
import { groupEnd } from '#/pages/generate/components/workspace/prompt/prompt.document'
import { groupDragExtensions, startGroupDrag } from '#/pages/generate/components/workspace/prompt/prompt.group-drag'
import { promptMeta } from '#/pages/generate/components/workspace/prompt/prompt.state'

import type { Extension, Range, RangeSet as RangeSetType } from '@codemirror/state'
import type { DecorationSet, LayerMarker, ViewUpdate } from '@codemirror/view'
import type { PromptEditorGroup, PromptEditorMeta } from '#/pages/generate/components/workspace/prompt/prompt.document'

/* MARK: transient UI state */

type PendingRange = { fromLine: number, toLine: number } | null

const setPendingRange = StateEffect.define<PendingRange>()
const setRenaming = StateEffect.define<string | null>()
const setSelected = StateEffect.define<string | null>()

/* 拖曳中的預覽範圍。純 UI，不進 document metadata，也不進 history。 */
const pendingRangeField = StateField.define<PendingRange>({
    create() {
        return null
    },
    update(value, transaction) {
        for (const effect of transaction.effects) {
            if (effect.is(setPendingRange)) return effect.value
        }
        return value
    },
})

/* 正在 inline rename 的 group id。同上，純 UI。 */
const renamingField = StateField.define<string | null>({
    create() {
        return null
    },
    update(value, transaction) {
        for (const effect of transaction.effects) {
            if (effect.is(setRenaming)) return effect.value
        }
        return value
    },
})

/* 觸控點選的 group cell，沒有 hover 時用它顯示「−」。純 UI。 */
const selectedField = StateField.define<string | null>({
    create() {
        return null
    },
    update(value, transaction) {
        for (const effect of transaction.effects) {
            if (effect.is(setSelected)) return effect.value
        }
        return value
    },
})

/* MARK: shared */

function metaChanged(update: ViewUpdate): boolean {
    return promptMeta(update.startState) !== promptMeta(update.state)
}

function uiChanged(update: ViewUpdate): boolean {
    return update.startState.field(pendingRangeField) !== update.state.field(pendingRangeField)
        || update.startState.field(renamingField) !== update.state.field(renamingField)
        || update.startState.field(selectedField) !== update.state.field(selectedField)
}

function groupRanges(meta: PromptEditorMeta, docLength: number) {
    return meta.groups.map((group, index) => ({
        group,
        from: group.start,
        to: groupEnd(meta, index, docLength),
    }))
}

function clampLine(line: number, lines: number): number {
    return Math.min(Math.max(line, 1), lines)
}

/* MARK: group name gutter */

type GroupCellOptions = {
    group: PromptEditorGroup
    renaming: boolean
    removable: boolean
    selected: boolean
}

class GroupNameMarker extends GutterMarker {
    constructor(private readonly options: GroupCellOptions) {
        super()
    }

    eq(other: GroupNameMarker): boolean {
        return other.options.group.id === this.options.group.id
            && other.options.group.name === this.options.group.name
            && other.options.group.enabled === this.options.group.enabled
            && other.options.renaming === this.options.renaming
            && other.options.removable === this.options.removable
            && other.options.selected === this.options.selected
    }

    toDOM(view: EditorView): Node {
        const { group, renaming, removable, selected } = this.options
        const root = document.createElement('div')
        root.className = 'cm-prompt-group-cell'
        root.dataset.groupId = group.id
        root.dataset.renaming = String(renaming)
        root.dataset.selected = String(selected)

        if (renaming) {
            root.append(renameInput(view, group))
            return root
        }

        const dot = document.createElement('span')
        dot.className = 'cm-prompt-group-dot'
        dot.dataset.enabled = String(group.enabled)

        const name = document.createElement('span')
        name.className = 'cm-prompt-group-name'
        name.textContent = group.name
        /* 固定欄寬下長名字會被截斷，補一個原生 tooltip */
        name.title = group.name

        root.append(dot, name)

        if (removable) {
            const remove = document.createElement('button')
            remove.className = 'cm-prompt-group-remove'
            remove.type = 'button'
            remove.textContent = '−'
            remove.title = t('generate.prompt.removeBoundary')
            root.append(remove)
        }

        return root
    }
}

/*
 * Rename input 是唯一允許取得 DOM focus 的 gutter control（plan risk 5）。
 * 它絕對定位覆蓋整個 cell，不參與尺寸計算，所以文字左緣不會位移。
 */
function renameInput(view: EditorView, group: PromptEditorGroup): HTMLInputElement {
    const input = document.createElement('input')
    input.className = 'cm-prompt-group-rename'
    input.value = group.name
    input.spellcheck = false

    /*
     * Enter/Escape 走完之後 marker 會重繪，input 被移出 DOM 就會補一個 blur。
     * 那個 blur 落在同一次 update 裡，再 dispatch 會撞上 CodeMirror 的
     * "update in progress"，所以先立旗標讓它自己跳過。
     */
    let settled = false
    const close = () => {
        settled = true
        view.dispatch({ effects: setRenaming.of(null) })
    }

    input.addEventListener('mousedown', event => event.stopPropagation())

    input.addEventListener('keydown', event => {
        if (isKey(event, 'Enter')) {
            event.preventDefault()
            settled = true
            renameGroup(view, group.id, input.value)
            close()
            view.focus()
            return
        }

        if (isKey(event, 'Escape')) {
            event.preventDefault()
            close()
            view.focus()
        }
    })

    /* 點到別處也視為提交；空字串不提交，group 保留原名 */
    input.addEventListener('blur', () => {
        if (settled) return
        if (view.state.field(renamingField) !== group.id) return
        settled = true

        /* blur 可能是 DOM 重繪帶出來的，延後一拍才 dispatch 才不會撞進 update */
        const value = input.value
        setTimeout(() => {
            renameGroup(view, group.id, value)
            if (view.state.field(renamingField) === group.id) close()
        }, 0)
    })

    setTimeout(() => {
        input.focus()
        input.select()
    }, 0)

    return input
}

const blankMarker = new class extends GutterMarker {
    eq(): boolean {
        return true
    }

    toDOM(): Node {
        const root = document.createElement('div')
        root.className = 'cm-prompt-group-cell'
        return root
    }
}()

const groupNameGutter = gutter({
    class: 'cm-prompt-group-gutter',
    renderEmptyElements: true,

    lineMarker(view, line) {
        const meta = promptMeta(view.state)
        const group = meta.groups.find(item => item.start === line.from)
        if (!group) return blankMarker

        return new GroupNameMarker({
            group,
            renaming: view.state.field(renamingField) === group.id,
            removable: meta.groups.length > 1,
            selected: view.state.field(selectedField) === group.id,
        })
    },

    lineMarkerChange(update) {
        return metaChanged(update) || uiChanged(update)
    },

    initialSpacer() {
        return blankMarker
    },

    domEventHandlers: {
        /*
         * 動作在 pointerdown 處理；這裡只擋掉滑鼠預設行為，保住 editor selection。
         * 觸控點擊之後瀏覽器補發的 mousedown 也會被擋，不會搶走剛開的改名輸入框焦點。
         */
        mousedown(_view, _line, event) {
            if (event.target instanceof HTMLElement && event.target.closest('.cm-prompt-group-cell')) event.preventDefault()
            return false
        },

        /*
         * 滑鼠與觸控共用。Rename 進行中時整個 cell 停用 dot / remove / double-click；
         * Disable words 模式（editor 不可編輯）時整個 gutter 不反應。
         */
        pointerdown(view, line, event) {
            /* 只接受主指標：第一根手指按著時，其他手指不開始新的手勢 */
            if (!(event instanceof PointerEvent) || !event.isPrimary || !(event.target instanceof HTMLElement)) return false
            if (!view.state.facet(EditorView.editable)) return false
            if (view.state.field(renamingField) !== null) return false
            if (event.pointerType === 'mouse' && event.button !== 0) return false

            const meta = promptMeta(view.state)
            const group = meta.groups.find(item => item.start === line.from)
            if (!group) return false

            /* 剛點選時「−」才出現在手指下，連點的第二下算改名，不算移除 */
            if (event.target.closest('.cm-prompt-group-remove') && !withinDoubleTap(view, group.id)) {
                event.preventDefault()
                return removeGroupBoundary(view, group.id)
            }

            if (event.target.closest('.cm-prompt-group-dot')) {
                event.preventDefault()
                return toggleGroup(view, group.id)
            }

            /* 其餘的 cell 區域本身就是 Move 的 drag handle，沒有另外的 Move icon */
            event.preventDefault()
            const touch = event.pointerType !== 'mouse'
            startGroupDrag(view, group.id, event, touch ? () => tapGroup(view, group.id) : undefined)
            return true
        },

        dblclick(view, line, event) {
            if (!(event.target instanceof HTMLElement)) return false
            if (!view.state.facet(EditorView.editable)) return false
            if (event.target.closest('.cm-prompt-group-dot')) return false
            if (event.target.closest('.cm-prompt-group-remove')) return false

            const group = promptMeta(view.state).groups.find(item => item.start === line.from)
            if (!group) return false

            event.preventDefault()
            view.dispatch({ effects: setRenaming.of(group.id) })
            return true
        },
    },
})

/*
 * 觸控點一下選取 cell（露出「−」），連點兩下改名；點其他地方取消選取。
 * 狀態與 window 監聽跟著 editor 建立與銷毀；group ID 只在單一 editor 內唯一，所以每個 editor 各一份。
 */
const groupTapPlugin = ViewPlugin.fromClass(class {
    lastTap: { groupId: string, time: number } | undefined
    /* 點到別處：取消選取，雙點計時也一併作廢，點回來不算連點 */
    private readonly deselect = (event: PointerEvent) => {
        const cell = event.target instanceof Element ? event.target.closest<HTMLElement>('.cm-prompt-group-cell') : null
        const own = cell && this.view.dom.contains(cell) ? cell.dataset.groupId : undefined
        if (own !== this.lastTap?.groupId) this.lastTap = undefined

        const selected = this.view.state.field(selectedField)
        if (selected !== null && own !== selected) this.view.dispatch({ effects: setSelected.of(null) })
    }

    constructor(private readonly view: EditorView) {
        window.addEventListener('pointerdown', this.deselect, true)
    }

    destroy() {
        window.removeEventListener('pointerdown', this.deselect, true)
    }
})

function withinDoubleTap(view: EditorView, groupId: string): boolean {
    const lastTap = view.plugin(groupTapPlugin)?.lastTap
    return lastTap?.groupId === groupId && performance.now() - lastTap.time < 400
}

function tapGroup(view: EditorView, groupId: string): void {
    const tap = view.plugin(groupTapPlugin)
    if (!tap) return
    const double = withinDoubleTap(view, groupId)
    tap.lastTap = double ? undefined : { groupId, time: performance.now() }
    if (double) {
        view.dispatch({ effects: setRenaming.of(groupId) })
        return
    }
    if (view.state.field(selectedField) !== groupId) view.dispatch({ effects: setSelected.of(groupId) })
}

/* MARK: line gutter drag */

/*
 * 只能由 line-number gutter 開始。垂直位移超過 4px 才算 drag，
 * 否則視為普通點擊，不建立 group、也不產生 history event。
 */
const dragThreshold = 4

function startLineDrag(view: EditorView, anchorLine: number, start: PointerEvent): void {
    let active = false

    const lineAt = (clientY: number): number => {
        const position = view.posAtCoords({ x: view.contentDOM.getBoundingClientRect().left + 1, y: clientY }, false)
        return clampLine(view.state.doc.lineAt(position).number, view.state.doc.lines)
    }

    const preview = (headLine: number) => {
        view.dispatch({ effects: setPendingRange.of(lineRange(anchorLine, headLine)) })
    }

    const cleanup = () => {
        window.removeEventListener('pointermove', onMove)
        window.removeEventListener('pointerup', onUp)
        window.removeEventListener('pointercancel', onCancel)
        window.removeEventListener('keydown', onKey)
    }

    const cancel = () => {
        cleanup()
        view.dispatch({ effects: setPendingRange.of(null) })
    }

    function onMove(event: PointerEvent) {
        if (event.pointerId !== start.pointerId) return
        if (!active && Math.abs(event.clientY - start.clientY) < dragThreshold) return
        active = true
        preview(lineAt(event.clientY))
    }

    function onUp(event: PointerEvent) {
        if (event.pointerId !== start.pointerId) return
        cleanup()
        const range = view.state.field(pendingRangeField)
        view.dispatch({ effects: setPendingRange.of(null) })

        if (!active || !range) return

        const created = createGroup(view, range.fromLine, range.toLine)
        if (created) {
            view.dispatch({ effects: setRenaming.of(created) })
        }
        event.preventDefault()
    }

    function onCancel(event: PointerEvent) {
        if (event.pointerId === start.pointerId) cancel()
    }

    function onKey(event: KeyboardEvent) {
        if (isKey(event, 'Escape')) cancel()
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onCancel)
    window.addEventListener('keydown', onKey)
}

const lineNumberGutter = lineNumbers({
    domEventHandlers: {
        /* 同 group cell：動作在 pointerdown，mousedown 只保住 editor selection */
        mousedown(_view, _line, event) {
            event.preventDefault()
            return false
        },
        pointerdown(view, line, event) {
            if (!(event instanceof PointerEvent) || !event.isPrimary) return false
            if (event.pointerType === 'mouse' && event.button !== 0) return false
            if (!view.state.facet(EditorView.editable)) return false
            if (view.state.field(renamingField) !== null) return false

            event.preventDefault()
            startLineDrag(view, view.state.doc.lineAt(line.from).number, event)
            return true
        },
    },
})

/* 拖曳預覽的藍色選取只出現在 line-number gutter */
const pendingLineMarker = new class extends GutterMarker {
    elementClass = 'cm-prompt-line-pending'
}()

const pendingLineMarkers = lineNumberMarkers.compute([pendingRangeField, 'doc'], (state): RangeSetType<GutterMarker> => {
    const range = state.field(pendingRangeField)
    if (!range) return RangeSet.empty as RangeSetType<GutterMarker>

    const markers: Range<GutterMarker>[] = []
    for (let line = range.fromLine; line <= Math.min(range.toLine, state.doc.lines); line += 1) {
        markers.push(pendingLineMarker.range(state.doc.line(line).from))
    }

    return RangeSet.of<GutterMarker>(markers)
})

/* MARK: line decorations */

const disabledLine = Decoration.line({ class: 'cm-prompt-group-off' })
const pendingLine = Decoration.line({ class: 'cm-prompt-line-covered' })

function lineDecorations(view: EditorView): DecorationSet {
    const meta = promptMeta(view.state)
    const doc = view.state.doc
    const disabled = groupRanges(meta, doc.length).filter(range => !range.group.enabled)
    const pending = view.state.field(pendingRangeField)
    if (disabled.length === 0 && !pending) return Decoration.none

    const decorations: Range<Decoration>[] = []

    for (const visible of view.visibleRanges) {
        for (const range of disabled) {
            const from = Math.max(visible.from, range.from)
            const to = Math.min(visible.to, range.to < doc.length ? range.to - 1 : range.to)
            if (from > to) continue

            let position = doc.lineAt(from).from
            while (position <= to) {
                const line = doc.lineAt(position)
                decorations.push(disabledLine.range(line.from))
                if (line.to + 1 > doc.length) break
                position = line.to + 1
            }
        }
    }

    if (pending) {
        for (let line = pending.fromLine; line <= Math.min(pending.toLine, doc.lines); line += 1) {
            decorations.push(pendingLine.range(doc.line(line).from))
        }
    }

    decorations.sort((a, b) => a.from - b.from)
    return Decoration.set(decorations, true)
}

const lineDecorationPlugin = ViewPlugin.fromClass(class {
    decorations: DecorationSet

    constructor(view: EditorView) {
        this.decorations = lineDecorations(view)
    }

    update(update: ViewUpdate) {
        if (update.docChanged || update.viewportChanged || metaChanged(update) || uiChanged(update)) {
            this.decorations = lineDecorations(update.view)
        }
    }
}, {
    decorations: plugin => plugin.decorations,
})

/* MARK: disabled group hatch */

/*
 * 暗紋是蓋住整組首末行的單一矩形，不是逐行背景 —— 45° 條紋才會跨行連續。
 *
 * 每個 group 是獨立的 div，background 預設從自己的左上角起算，兩組相位會對不上。
 * 這裡把 background-position 綁到矩形在 document 座標系的位置，
 * 等於所有矩形共用同一個 pattern 原點。
 */
class HatchMarker implements LayerMarker {
    constructor(
        readonly left: number,
        readonly top: number,
        readonly width: number,
        readonly height: number,
    ) {}

    eq(other: LayerMarker): boolean {
        return other instanceof HatchMarker
            && other.left === this.left
            && other.top === this.top
            && other.width === this.width
            && other.height === this.height
    }

    draw(): HTMLElement {
        const element = document.createElement('div')
        element.className = 'cm-prompt-hatch'
        this.adjust(element)
        return element
    }

    update(dom: HTMLElement): boolean {
        this.adjust(dom)
        return true
    }

    private adjust(element: HTMLElement): void {
        element.style.left = `${this.left}px`
        element.style.top = `${this.top}px`
        element.style.width = `${this.width}px`
        element.style.height = `${this.height}px`
        element.style.backgroundPosition = `${-this.left}px ${-this.top}px`
    }
}

const disabledHatchLayer = layer({
    above: false,
    class: 'cm-prompt-hatch-layer',

    update(update) {
        return update.docChanged || update.viewportChanged || update.geometryChanged || metaChanged(update)
    },

    markers(view) {
        const meta = promptMeta(view.state)
        const docLength = view.state.doc.length

        const scrollRect = view.scrollDOM.getBoundingClientRect()
        const baseTop = scrollRect.top - view.scrollDOM.scrollTop
        const baseLeft = scrollRect.left - view.scrollDOM.scrollLeft
        const contentRect = view.contentDOM.getBoundingClientRect()
        const left = contentRect.left - baseLeft
        const width = view.contentDOM.clientWidth
        const padding = view.documentPadding
        const lastIndex = meta.groups.length - 1

        return groupRanges(meta, docLength)
            .map((range, index) => ({ ...range, index }))
            .filter(range => !range.group.enabled)
            .map(range => {
                const first = view.lineBlockAt(range.from)
                const last = view.lineBlockAt(Math.max(range.from, range.to - 1))

                /*
                 * 首末組要把 content 的上下 padding 一起吃掉，否則 text area 頂端
                 * 或底部會露出一條沒有紋的暗帶。
                 */
                const padTop = range.index === 0 ? padding.top : 0
                const padBottom = range.index === lastIndex ? padding.bottom : 0
                const top = view.documentTop + first.top - baseTop - padTop
                const height = last.bottom - first.top + padTop + padBottom

                return new HatchMarker(left, top, width, Math.max(height, 0))
            })
    },
})

/* MARK: extension */

export function promptGutters(): Extension {
    return [
        lineNumberGutter,
        pendingLineMarkers,
        groupNameGutter,
    ]
}

export function promptGroupLayers(): Extension {
    return [
        pendingRangeField,
        renamingField,
        selectedField,
        groupTapPlugin,
        lineDecorationPlugin,
        disabledHatchLayer,
        groupDragExtensions(),
    ]
}
