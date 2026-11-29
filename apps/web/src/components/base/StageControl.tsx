import { splitProps } from 'solid-js'

import { Button } from '#/components/base/Button'
import { mergeClasses } from '#/utils/style'

import type { ComponentProps, JSX } from 'solid-js'

type ButtonProps = ComponentProps<typeof Button>

/* 疊在照片上的玻璃底；不能按的區塊（計數、標籤、縮圖列底）直接用 */
export const stageGlass = 'border border-stage-line bg-stage-control text-on-stage backdrop-blur-[8px]'

/* 單顆玻璃鈕：自己帶玻璃，直接疊在圖片上 */
export function StageButton(props: ButtonProps) {
    return (
        <Button
            variant='ghost'
            {...props}
            classes={{ root: mergeClasses('h-8 w-8 rounded-md p-0', stageGlass, 'hover:bg-stage-control-hover disabled:opacity-30', props.classes?.root) }}
        />
    )
}

type StageBarProps = {
    class?: string
    children: JSX.Element
}

/* 玻璃工具列：玻璃在外框，條內用 StageBar.Button */
function StageBarRoot(props: StageBarProps) {
    return (
        <div class={mergeClasses('z-10 flex h-8 items-center gap-1 rounded-md px-1', stageGlass, props.class)}>
            {props.children}
        </div>
    )
}

function StageBarButton(props: ButtonProps & { selected?: boolean }) {
    const [local, rest] = splitProps(props, ['selected', 'classes'])

    return (
        <Button
            variant='ghost'
            {...rest}
            classes={{
                root: mergeClasses(
                    'h-7 w-7 shrink-0 rounded p-0 text-on-stage hover:bg-stage-control-hover disabled:opacity-30',
                    local.selected && 'bg-on-stage/20 hover:bg-on-stage/20',
                    local.classes?.root,
                ),
            }}
        />
    )
}

function StageBarSeparator() {
    return <span class='mx-1 h-[18px] w-px shrink-0 bg-stage-ring' />
}

export const StageBar = Object.assign(StageBarRoot, {
    Button: StageBarButton,
    Separator: StageBarSeparator,
})
