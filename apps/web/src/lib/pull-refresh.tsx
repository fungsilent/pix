import { RefreshCw } from 'lucide-solid'
import { createSignal, Show } from 'solid-js'

const threshold = 64
const maxPull = 96

/* 手指移動距離減半當阻尼，最多拉到 maxPull */
export function pullDistance(deltaY: number): number {
    return Math.min(maxPull, Math.max(0, deltaY) / 2)
}

console.assert(pullDistance(-10) === 0 && pullDistance(0) === 0, 'pullDistance: no pull upward')
console.assert(pullDistance(127) < threshold && pullDistance(128) >= threshold, 'pullDistance: threshold at 128px finger move')
console.assert(pullDistance(10_000) === maxPull, 'pullDistance: capped')

type PullRefreshOptions = {
    enabled: () => boolean
    onRefresh: () => Promise<unknown>
}

/* 按鈕與下拉共用同一個刷新狀態（進行中由直條按鈕顯示）；下拉用 touch 事件，因為往下拉時瀏覽器會對 pointer 發 pointercancel */
export function createPullRefresh(options: PullRefreshOptions) {
    const [pull, setPull] = createSignal(0)
    const [refreshing, setRefreshing] = createSignal(false)
    let element: HTMLElement | undefined
    let startY: number | undefined

    const refresh = () => {
        if (refreshing()) return
        setRefreshing(true)
        void options.onRefresh().finally(() => setRefreshing(false))
    }
    const onTouchStart = (event: TouchEvent) => {
        startY = options.enabled() && !refreshing() && element?.scrollTop === 0 ? event.touches[0]?.clientY : undefined
    }
    const onTouchMove = (event: TouchEvent) => {
        const y = event.touches[0]?.clientY
        if (startY !== undefined && y !== undefined) setPull(pullDistance(y - startY))
    }
    const onTouchEnd = () => {
        if (startY === undefined) return
        startY = undefined
        if (pull() >= threshold) refresh()
        setPull(0)
    }

    return {
        refresh,
        refreshing,
        pull,
        bind(target: HTMLElement) {
            element = target
            target.addEventListener('touchstart', onTouchStart, { passive: true })
            target.addEventListener('touchmove', onTouchMove, { passive: true })
            target.addEventListener('touchend', onTouchEnd)
            target.addEventListener('touchcancel', onTouchEnd)
        },
    }
}

export type PullRefresh = ReturnType<typeof createPullRefresh>

/* 拉動時頂端的指示：高度跟著拉動距離，拉到門檻剛好轉一圈；放開就收回 */
export function PullRefreshIndicator(props: { pull: PullRefresh }) {
    return (
        <Show when={props.pull.pull() > 0}>
            <div
                class='flex shrink-0 items-center justify-center overflow-hidden text-fg-muted'
                style={{ height: `${props.pull.pull()}px` }}
            >
                <RefreshCw
                    size={16}
                    strokeWidth={1.8}
                    style={{ transform: `rotate(${props.pull.pull() / threshold * 360}deg)` }}
                />
            </div>
        </Show>
    )
}
