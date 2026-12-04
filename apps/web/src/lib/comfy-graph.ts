import { comfy } from '@pix/shared'

import { formatJsonText, getJsonIntegerText, isJsonContainerText, stringifyJsonPreservingIntegers } from '#/lib/json'

import type { Comfy } from '@pix/shared'

/*
 * ComfyUI API graph 的常見形狀推斷：Metadata 用來讀值，Workflow 的 Auto map 用來綁定。
 * 只認帶 seed／steps／cfg／sampler_name 的 sampler、它的 latent 來源與 prompt、LoRA 清單節點，
 * 以及讀路徑的參考圖／遮罩節點。
 */

export type GraphNodeValue =
    | { kind: 'link', nodeId: string, output: number }
    | { kind: 'text' | 'number' | 'json' | 'other', text: string }

export type GraphNode = {
    id: string
    classType: string
    title: string | undefined
    inputs: { name: string, value: GraphNodeValue }[]
}

export type GraphInput = { node: GraphNode, input: string }

export type GraphParts = {
    sampler?: GraphNode | undefined
    seedInput?: 'seed' | 'noise_seed' | undefined
    latent?: GraphNode | undefined
    positive?: GraphInput | undefined
    negative?: GraphInput | undefined
    loraData?: GraphNode | undefined
    referenceImage?: GraphInput | undefined
    maskImage?: GraphInput | undefined
}

/* 依節點 ID 排序 */
export function toGraphNodes(graph: Comfy.Graph): GraphNode[] {
    return Object.entries(graph)
        .sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true }))
        .map(([id, node]) => ({
            id,
            classType: node.class_type,
            title: node._meta?.title,
            inputs: Object.entries(node.inputs).map(([name, input]) => ({ name, value: toNodeValue(input) })),
        }))
}

function toNodeValue(value: unknown): GraphNodeValue {
    if (comfy.isGraphLink(value)) return { kind: 'link', nodeId: value[0], output: value[1] }
    const integer = getJsonIntegerText(value)
    if (integer !== undefined) return { kind: 'number', text: integer }
    if (typeof value === 'string') {
        return isJsonContainerText(value) ? { kind: 'json', text: formatJsonText(value.trim()) } : { kind: 'text', text: value }
    }
    if (typeof value === 'number') return { kind: 'number', text: String(value) }
    return { kind: 'other', text: stringifyJsonPreservingIntegers(value) }
}

/* 文字編碼節點放提示詞的欄位，加上 Pix 自己的 PromptStack */
const promptFields = ['PromptStackState', 'text', 'text_g', 'text_l', 'clip_l', 'clip_g', 't5xxl', 'prompt']
const sourceFields = ['PromptStackState', 'value', 'text', 'string', 'prompt', 'text_g', 'text_l']

export function graphInputValue(node: GraphNode | undefined, name: string): GraphNodeValue | undefined {
    return node?.inputs.find(item => item.name === name)?.value
}

/* 順著連線找到真正放值的 input：來源節點只有一個 input（Primitive、Seed 之類）才繼續往上；最多 8 層 */
export function resolveGraphInput(nodes: GraphNode[], node: GraphNode | undefined, name: string): GraphInput | undefined {
    let current = node
    let field = name
    for (let depth = 0; current && depth < 8; depth += 1) {
        const value = graphInputValue(current, field)
        if (!value) return undefined
        if (value.kind !== 'link') return { node: current, input: field }
        const source = nodes.find(item => item.id === value.nodeId)
        if (source?.inputs.length !== 1) return undefined
        current = source
        field = source.inputs[0]!.name
    }
    return undefined
}

/* acceptedPromptFields：可接受的提示詞欄位；走訪會略過其他欄位繼續往上游找 */
export function findGraphParts(nodes: GraphNode[], acceptedPromptFields: readonly string[] = promptFields): GraphParts {
    const byId = new Map(nodes.map(node => [node.id, node]))
    const input = graphInputValue
    const has = (node: GraphNode, names: string[]) => names.every(name => input(node, name) !== undefined)
    const linked = (value: GraphNodeValue | undefined) => value?.kind === 'link' ? byId.get(value.nodeId) : undefined
    const parts: GraphParts = {}

    // MARK: sampler
    const samplers = nodes.filter(node => has(node, ['steps', 'cfg', 'sampler_name']) && (input(node, 'seed') ?? input(node, 'noise_seed')))
    /* 起點是 latent 上游沒有其他 sampler 的那個；多段重繪（txt2img 後接 img2img、base＋refiner）都會選到第一段 */
    const afterSampler = (node: GraphNode) => {
        const queue = [linked(input(node, 'latent_image'))]
        const seen = new Set<string>()
        while (queue.length > 0 && seen.size < 64) {
            const current = queue.shift()
            if (!current || seen.has(current.id)) continue
            if (samplers.includes(current)) return true
            seen.add(current.id)
            queue.push(...current.inputs.map(item => linked(item.value)))
        }
        return false
    }
    const isEmptyLatent = (node: GraphNode) => node.classType.includes('EmptyLatent') && has(node, ['width', 'height'])
    /* txt 路徑：latent 往上游、不穿過其他 sampler 就接到空白 latent；outpaint 補畫這類前置 sampler 接不到 */
    const emptyLatentOf = (node: GraphNode) => {
        const queue = [linked(input(node, 'latent_image'))]
        const seen = new Set<string>()
        while (queue.length > 0 && seen.size < 64) {
            const current = queue.shift()
            if (!current || seen.has(current.id) || samplers.includes(current)) continue
            if (isEmptyLatent(current)) return current
            seen.add(current.id)
            queue.push(...current.inputs.map(item => linked(item.value)))
        }
        return undefined
    }
    const sampler = samplers.find(node => emptyLatentOf(node)) ?? samplers.find(node => !afterSampler(node)) ?? samplers[0]
    if (sampler) {
        parts.sampler = sampler
        parts.seedInput = input(sampler, 'seed') ? 'seed' : 'noise_seed'
    }

    // MARK: latent
    const latentFrom = linked(input(sampler, 'latent_image'))
    parts.latent = (sampler && emptyLatentOf(sampler))
        ?? (latentFrom && has(latentFrom, ['width', 'height']) ? latentFrom : nodes.find(isEmptyLatent))

    // MARK: prompts
    /* 從 sampler 的 positive／negative 往上游找，第一個帶提示詞欄位的節點就是它；最多 16 個節點 */
    const findPrompt = (start: GraphNode | undefined) => {
        const queue = start ? [start] : []
        const seen = new Set<string>()
        while (queue.length > 0 && seen.size < 16) {
            const node = queue.shift()!
            if (seen.has(node.id)) continue
            seen.add(node.id)

            for (const name of acceptedPromptFields) {
                const found = resolveText(byId, node, name)
                if (found) return found
            }
            for (const item of node.inputs) {
                const next = linked(item.value)
                if (next) queue.push(next)
            }
        }
        return undefined
    }
    parts.positive = findPrompt(linked(input(sampler, 'positive')))
    parts.negative = findPrompt(linked(input(sampler, 'negative')))

    // MARK: LoRA
    parts.loraData = nodes.find(node => input(node, 'lora_data') !== undefined)

    // MARK: image paths
    /* Pix 傳的是絕對路徑，只認讀路徑的讀圖節點；節點或值來源的標題含 mask 就是遮罩 */
    for (const node of nodes) {
        if (!/image/i.test(node.classType) || !/path/i.test(node.classType)) continue
        const found = resolveGraphInput(nodes, node, 'image')
        if (!found || graphInputValue(found.node, found.input)?.kind !== 'text') continue
        const isMask = [node, found.node].some(item => item.title?.toLowerCase().includes('mask'))
        if (isMask) parts.maskImage ??= found
        else parts.referenceImage ??= found
    }

    return parts
}

/* 順著連線找到真正放文字的節點；最多走 8 層 */
function resolveText(byId: Map<string, GraphNode>, start: GraphNode, field: string): GraphInput | undefined {
    let node = start
    let name = field
    for (let depth = 0; depth < 8; depth += 1) {
        const value = graphInputValue(node, name)
        if (value?.kind === 'text' || value?.kind === 'json') return { node, input: name }
        if (value?.kind !== 'link') return undefined
        const source = byId.get(value.nodeId)
        const next = source && sourceFields.find(candidate => source.inputs.some(item => item.name === candidate))
        if (!source || !next) return undefined
        node = source
        name = next
    }
    return undefined
}
