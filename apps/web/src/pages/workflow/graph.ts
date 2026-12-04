import { comfy } from '@pix/shared'

import { findGraphParts, graphInputValue, resolveGraphInput, toGraphNodes } from '#/lib/comfy-graph'
import { t } from '#/lib/i18n'

import type { Comfy, ConfigSchema, GeneratorField } from '@pix/shared'
import type { GraphInput, GraphNode, GraphNodeValue } from '#/lib/comfy-graph'

export type GraphParse =
    | { status: 'empty' }
    | { status: 'invalid-json', message: string }
    | { status: 'invalid-graph', reason: Comfy.ParseApiGraphFailure }
    | { status: 'ok', graph: Comfy.Graph }

export function parseGraphText(text: string): GraphParse {
    if (text.trim().length === 0) {
        return { status: 'empty' }
    }

    let value: unknown

    try {
        value = JSON.parse(text)
    }
    catch (error) {
        return {
            status: 'invalid-json',
            message: error instanceof Error ? error.message : t('workflow.graph.invalidJson'),
        }
    }

    const result = comfy.parseApiGraph(value)

    if (!result.ok) {
        return { status: 'invalid-graph', reason: result.reason }
    }

    return { status: 'ok', graph: result.graph }
}

/* Auto map：只綁實際放值的 input（接線就順著 Primitive 類節點往上找）；提示詞只綁 PromptStack，因為 Server 一律寫 PromptStack JSON */
export function inferMapping(graph: Comfy.Graph): ConfigSchema {
    const nodes = toGraphNodes(graph)
    const parts = findGraphParts(nodes, ['PromptStackState'])
    const mapping: ConfigSchema = {}
    const bind = (field: GeneratorField, found: GraphInput | undefined) => {
        if (found) mapping[field] = { nodeId: found.node.id, input: found.input }
    }
    /* 順著連線找到的值型別要對得上，避免綁到 JSON 狀態之類的欄位 */
    const value = (node: GraphNode | undefined, input: string, kinds: GraphNodeValue['kind'][] = ['number']) => {
        const found = resolveGraphInput(nodes, node, input)
        const kind = found && graphInputValue(found.node, found.input)?.kind
        return kind && kinds.includes(kind) ? found : undefined
    }

    bind('seed', value(parts.sampler, parts.seedInput ?? 'seed'))
    bind('steps', value(parts.sampler, 'steps'))
    bind('cfg', value(parts.sampler, 'cfg'))
    bind('samplerName', value(parts.sampler, 'sampler_name', ['text']))
    bind('denoise', value(parts.sampler, 'denoise'))
    bind('width', value(parts.latent, 'width'))
    bind('height', value(parts.latent, 'height'))
    bind('batchSize', value(parts.latent, 'batch_size'))
    bind('positivePrompt', parts.positive)
    bind('negativePrompt', parts.negative)
    bind('loraData', value(parts.loraData, 'lora_data', ['json', 'text']))
    bind('referenceImagePath', parts.referenceImage)
    bind('maskImagePath', parts.maskImage)

    return mapping
}

if (import.meta.env.DEV) {
    const inferred = inferMapping({
        3: { class_type: 'KSampler', inputs: { seed: 1, steps: 30, cfg: 4, sampler_name: 'euler', denoise: 1, latent_image: ['5', 0], positive: ['6', 0], negative: ['9', 0] } },
        5: { class_type: 'EmptyLatentImage', inputs: { width: 768, height: 1280, batch_size: 1 } },
        6: { class_type: 'PromptStack', inputs: { PromptStackState: '{"rows":[]}' } },
        7: { class_type: 'CLIPTextEncode', inputs: { text: 'blurry' } },
        8: { class_type: 'LoraStack', inputs: { lora_data: '[]' } },
        9: { class_type: 'ConditioningCombine', inputs: { conditioning_1: ['7', 0], conditioning_2: ['10', 0] } },
        10: { class_type: 'PromptStack', inputs: { PromptStackState: '{"rows":[]}' } },
    })
    console.assert(
        JSON.stringify(inferred) === JSON.stringify({
            seed: { nodeId: '3', input: 'seed' },
            steps: { nodeId: '3', input: 'steps' },
            cfg: { nodeId: '3', input: 'cfg' },
            samplerName: { nodeId: '3', input: 'sampler_name' },
            denoise: { nodeId: '3', input: 'denoise' },
            width: { nodeId: '5', input: 'width' },
            height: { nodeId: '5', input: 'height' },
            batchSize: { nodeId: '5', input: 'batch_size' },
            positivePrompt: { nodeId: '6', input: 'PromptStackState' },
            negativePrompt: { nodeId: '10', input: 'PromptStackState' },
            loraData: { nodeId: '8', input: 'lora_data' },
        }),
        'inferMapping self-check failed',
        inferred,
    )

    /* outpaint 補畫的前置 sampler 不能被選中；數值經 Primitive 節點取得 */
    const nested = inferMapping({
        'pre': { class_type: 'KSampler', inputs: { seed: ['seed', 0], steps: ['steps', 0], cfg: ['cfg', 0], sampler_name: 'euler', denoise: 1, latent_image: ['ref', 0], positive: ['pos', 0], negative: ['pos', 0] } },
        'main': { class_type: 'KSampler', inputs: { seed: ['seed', 0], steps: ['steps', 0], cfg: ['cfg', 0], sampler_name: 'dpmpp_2m', denoise: 0.7, latent_image: ['switch', 0], positive: ['pos', 0], negative: ['pos', 0] } },
        'switch': { class_type: 'ComfySwitchNode', inputs: { switch: true, on_true: ['pre', 0], on_false: ['size', 0] } },
        'size': { class_type: 'EmptyLatentImage', inputs: { width: ['w', 0], height: ['h', 0], batch_size: 1 } },
        'seed': { class_type: 'SeedNode', inputs: { seed: 0 } },
        'steps': { class_type: 'PrimitiveInt', inputs: { value: 30 } },
        'cfg': { class_type: 'PrimitiveFloat', inputs: { value: 3 } },
        'w': { class_type: 'PrimitiveInt', inputs: { value: 1536 } },
        'h': { class_type: 'PrimitiveInt', inputs: { value: 864 } },
        'pos': { class_type: 'PixaromaPromptStack', inputs: { PromptStackState: '{"rows":[]}' } },
        'refPath': { class_type: 'PrimitiveString', inputs: { value: '' }, _meta: { title: 'Reference Image Path' } },
        'maskPath': { class_type: 'PrimitiveString', inputs: { value: '' }, _meta: { title: 'Mask Image Path' } },
        'ref': { class_type: 'LoadImageFromPath', inputs: { image: ['refPath', 0] } },
        'mask': { class_type: 'LoadImageFromPath', inputs: { image: ['maskPath', 0] } },
    })
    console.assert(
        nested.samplerName?.nodeId === 'main' && nested.denoise?.nodeId === 'main'
        && nested.seed?.nodeId === 'seed' && nested.steps?.nodeId === 'steps' && nested.cfg?.input === 'value'
        && nested.width?.nodeId === 'w' && nested.height?.nodeId === 'h' && nested.batchSize?.nodeId === 'size'
        && nested.referenceImagePath?.nodeId === 'refPath' && nested.maskImagePath?.nodeId === 'maskPath',
        'inferMapping nested self-check failed',
        nested,
    )
}
