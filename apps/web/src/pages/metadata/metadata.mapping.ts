import { v4 as uuidv4 } from 'uuid'

import { findGraphParts, graphInputValue, resolveGraphInput } from '#/lib/comfy-graph'
import { t } from '#/lib/i18n'
import { cloneGenerateValues, draftGenerateValues, referenceSize } from '#/pages/generate/form'
import { alignImageSize } from '#/utils/image-size'

import type { TaskApi } from '@pix/shared'
import type { GraphInput } from '#/lib/comfy-graph'
import type { GenerateValues, ReferenceImage } from '#/pages/generate/form'
import type { DraftDefaultField } from '#/pages/generate/state/session'
import type { MetadataEntry, MetadataNode, MetadataNodeValue } from '#/pages/metadata/metadata.parse'

/*
 * 從 ComfyUI API graph 取出 Generate 草稿的值。
 * 節點推斷在 lib/comfy-graph，這裡只讀值。
 */

type PromptDocument = TaskApi.TaskPromptDocument

export type GraphCopy = {
    seed?: string | undefined
    steps?: number | undefined
    cfg?: number | undefined
    sampler?: string | undefined
    denoise?: number | undefined
    width?: number | undefined
    height?: number | undefined
    batch?: number | undefined
    positive?: PromptDocument | undefined
    negative?: PromptDocument | undefined
    lora?: { name: string, weight: number }[]
}

export function copyFromGraph(entry: MetadataEntry): GraphCopy {
    const input = graphInputValue
    const parts = findGraphParts(entry.nodes)
    const result: GraphCopy = {}

    const number = (node: MetadataNode | undefined, name: string) => {
        const found = resolveGraphInput(entry.nodes, node, name)
        const value = found && input(found.node, found.input)
        return value?.kind === 'number' && Number.isFinite(Number(value.text)) ? value.text : undefined
    }

    // MARK: sampler
    const { sampler, latent } = parts
    if (sampler) {
        result.seed = number(sampler, parts.seedInput ?? 'seed')
        const steps = number(sampler, 'steps')
        if (steps) result.steps = Number(steps)
        const cfg = number(sampler, 'cfg')
        if (cfg) result.cfg = Number(cfg)
        const denoise = number(sampler, 'denoise')
        if (denoise) result.denoise = Number(denoise)
        const found = resolveGraphInput(entry.nodes, sampler, 'sampler_name')
        const name = found && input(found.node, found.input)
        if (name?.kind === 'text') result.sampler = name.text
    }

    // MARK: latent
    if (latent) {
        const width = number(latent, 'width')
        const height = number(latent, 'height')
        const batch = number(latent, 'batch_size')
        if (width) result.width = Number(width)
        if (height) result.height = Number(height)
        if (batch) result.batch = Number(batch)
    }

    // MARK: prompts
    const toPrompt = (found: GraphInput | undefined) => {
        const value = found && input(found.node, found.input)
        return value && value.kind !== 'link' ? toPromptDocument(value.text, found.input === 'PromptStackState') : undefined
    }
    result.positive = toPrompt(parts.positive)
    result.negative = toPrompt(parts.negative)

    // MARK: LoRA
    if (parts.loraData) {
        result.lora = parseLoraData(input(parts.loraData, 'lora_data'))
    }
    else {
        /* 一個 LoraLoader 一個 LoRA 的舊式 graph */
        const loaders = entry.nodes.filter(node => input(node, 'lora_name')?.kind === 'text')
        if (loaders.length > 0) {
            result.lora = loaders.map(node => ({
                name: (input(node, 'lora_name') as { text: string }).text,
                weight: Number((input(node, 'strength_model') as { text?: string } | undefined)?.text ?? 1),
            }))
        }
    }

    return result
}

/* PromptStack 的每一列成為一個群組；一般文字整段一個群組 */
function toPromptDocument(text: string, stack: boolean): PromptDocument {
    const rows = stack ? parseStackRows(text) : undefined
    if (!rows || rows.length === 0) {
        return { text, groups: [{ id: 'metadata-0', name: 'Default', fromLine: 1, toLine: text.split('\n').length, enabled: true, disabledTokenIndexes: [] }] }
    }

    let line = 1
    const groups = rows.map((row, index) => {
        const count = row.text.split('\n').length
        const group = { id: `metadata-${index}`, name: row.label || 'Default', fromLine: line, toLine: line + count - 1, enabled: row.enabled, disabledTokenIndexes: [] }
        line += count
        return group
    })
    return { text: rows.map(row => row.text).join('\n'), groups }
}

function parseStackRows(text: string): { enabled: boolean, label: string, text: string }[] | undefined {
    try {
        const value: unknown = JSON.parse(text)
        const rows = (value as { rows?: unknown })?.rows
        if (!Array.isArray(rows)) return undefined
        return rows.flatMap(row => {
            const { enabled, label, text: rowText } = (row ?? {}) as Record<string, unknown>
            return typeof rowText === 'string'
                ? [{ enabled: enabled !== false, label: typeof label === 'string' ? label.trim() : '', text: rowText }]
                : []
        })
    }
    catch {
        return undefined
    }
}

function parseLoraData(value: MetadataNodeValue | undefined): { name: string, weight: number }[] {
    if (value?.kind !== 'json' && value?.kind !== 'text') return []
    try {
        const rows: unknown = JSON.parse(value.text)
        if (!Array.isArray(rows)) return []
        return rows.flatMap(row => {
            const { on, lora, str } = (row ?? {}) as Record<string, unknown>
            return on !== false && typeof lora === 'string' && lora
                ? [{ name: lora, weight: typeof str === 'number' ? str : 1 }]
                : []
        })
    }
    catch {
        return []
    }
}

/* MARK: Generate draft */
/* 找到的欄位蓋過草稿預設值；找不到的列出來，連同目前採用的預設值 */
export function toGenerateDraft(copy: GraphCopy, referenceImage?: ReferenceImage): { values: GenerateValues, defaults: { field: DraftDefaultField, value: string }[] } {
    const values = cloneGenerateValues(draftGenerateValues)
    const size = referenceImage && referenceSize(referenceImage)
    values.referenceImage = referenceImage ?? null
    const defaults: { field: DraftDefaultField, value: string }[] = []
    const take = <K extends DraftDefaultField & keyof GenerateValues>(field: K, found: GenerateValues[K] | undefined, shown: () => string) => {
        if (found === undefined) defaults.push({ field, value: shown() })
        else values[field] = found
    }
    const firstLine = (document: PromptDocument) => document.text.split('\n').find(line => line.trim())?.trim() ?? ''

    take('seed', copy.seed, () => t('common.random'))
    take('steps', copy.steps, () => String(values.steps))
    take('cfg', copy.cfg, () => String(values.cfg))
    take('sampler', copy.sampler, () => values.sampler)
    take('denoise', referenceImage && copy.denoise === 1 ? undefined : copy.denoise, () => String(values.denoise))
    const aligned = (value: number | undefined) => value === undefined ? undefined : alignImageSize(value)
    take('width', aligned(size?.width ?? copy.width), () => String(values.width))
    take('height', aligned(size?.height ?? copy.height), () => String(values.height))
    take('batch', copy.batch, () => String(values.batch))
    take('positive', copy.positive, () => firstLine(values.positive))
    take('negative', copy.negative, () => firstLine(values.negative))
    if (copy.lora) {
        values.lora = copy.lora.map(lora => ({ id: `lora-${uuidv4()}`, name: lora.name, weight: Math.min(Math.max(lora.weight, 0), 2) }))
    }
    return { values, defaults }
}
