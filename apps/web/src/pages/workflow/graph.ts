import { comfy } from '@silent-pix/shared'

import { findGraphParts, graphInputValue, toGraphNodes } from '#/lib/comfy-graph'
import { t } from '#/lib/i18n'

import type { Comfy, ConfigSchema, GeneratorField } from '@silent-pix/shared'
import type { GraphNode } from '#/lib/comfy-graph'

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

/* Auto map：只綁沒有接連線的 input；提示詞只綁 PromptStack，因為 Server 一律寫 PromptStack JSON */
export function inferMapping(graph: Comfy.Graph): ConfigSchema {
    const parts = findGraphParts(toGraphNodes(graph), ['PromptStackState'])
    const mapping: ConfigSchema = {}
    const bind = (field: GeneratorField, node: GraphNode | undefined, input: string) => {
        const value = graphInputValue(node, input)
        if (node && value && value.kind !== 'link') mapping[field] = { nodeId: node.id, input }
    }

    bind('seed', parts.sampler, parts.seedInput ?? 'seed')
    bind('steps', parts.sampler, 'steps')
    bind('cfg', parts.sampler, 'cfg')
    bind('samplerName', parts.sampler, 'sampler_name')
    bind('denoise', parts.sampler, 'denoise')
    bind('width', parts.latent, 'width')
    bind('height', parts.latent, 'height')
    bind('batchSize', parts.latent, 'batch_size')
    if (parts.positive) bind('positivePrompt', parts.positive.node, parts.positive.input)
    if (parts.negative) bind('negativePrompt', parts.negative.node, parts.negative.input)
    bind('loraData', parts.loraData, 'lora_data')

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
}
