import type { Comfy, ConfigSchema, TaskApi } from '@pix/shared'

export type ComfyNode = {
    class_type: string
    inputs: Record<string, unknown>
}

export type ComfyPrompt = Record<string, ComfyNode>

/* 就是 tasks.config 欄位的內容，形狀由 contract 定義，這裡不另外寫一份 */
export type GenerateConfig = TaskApi.TaskGenerateConfig

/* 只存在於這一次執行，絕不寫進 tasks.config，也絕不進 log */
export type GenerateRuntime = {
    /* ComfyUI 看得到的絕對路徑；空字串代表未提供該圖片 */
    referenceImagePath: string
    maskImagePath: string
}

/* null = task 沒記錄這個欄位（workflow 沒 mapping） */
type GeneratorInput = {
    seed: number | null
    steps: number | null
    cfg: number | null
    samplerName: string | null
    width: number | null
    height: number | null
    batchSize: number | null
    positivePrompt: string | null
    negativePrompt: string | null
    loraData: string | null
    denoise: number | null
    referenceImagePath: string
    maskImagePath: string
}

/* Graph 依參考圖與遮罩路徑選擇生成模式。 */
export const txt2imgRuntime: GenerateRuntime = {
    referenceImagePath: '',
    maskImagePath: '',
}

export class ComfyPromptError extends Error {
    readonly code = 'COMFY_PROMPT_BUILD_ERROR'

    constructor(message: string) {
        super(message)
        this.name = 'ComfyPromptError'
    }
}

export function buildComfyPrompt(
    graph: Comfy.Graph,
    configSchema: ConfigSchema,
    generateConfig: GenerateConfig,
    runtime: GenerateRuntime,
): ComfyPrompt {
    const prompt = structuredClone(graph) as unknown as Record<string, unknown>
    const input = toGeneratorInput(generateConfig, runtime)

    for (const [key, mapping] of Object.entries(configSchema)) {
        if (!(key in input)) {
            continue
        }

        const node = prompt[mapping.nodeId]

        if (!isComfyNode(node)) {
            throw new ComfyPromptError(`Workflow node "${mapping.nodeId}" does not exist.`)
        }

        if (!(mapping.input in node.inputs)) {
            throw new ComfyPromptError(
                `Workflow input "${mapping.nodeId}.${mapping.input}" does not exist.`,
            )
        }

        const value = input[key as keyof GeneratorInput]

        if (value === null) {
            throw new ComfyPromptError(`Task has no value for mapped field "${key}".`)
        }

        node.inputs[mapping.input] = value
    }

    return prompt as ComfyPrompt
}

function toGeneratorInput(taskConfig: GenerateConfig, runtime: GenerateRuntime): GeneratorInput {
    const { config, prompt, lora } = taskConfig

    return {
        seed: config.seed === null
            ? null
            : Number(resolveSeed(config.seed)),
        steps: config.steps,
        cfg: config.cfg,
        samplerName: config.sampler,
        width: config.width,
        height: config.height,
        batchSize: config.batch,
        positivePrompt: prompt.positive && serializePrompt(prompt.positive),
        negativePrompt: prompt.negative && serializePrompt(prompt.negative),
        loraData: lora && JSON.stringify(lora.map(item => ({
            on: true,
            lora: item.name,
            str: item.weight,
            vid: 1,
            v2a: 1,
            aud: 1,
            a2v: 1,
            other: 1,
        }))),
        denoise: config.denoise,
        referenceImagePath: runtime.referenceImagePath,
        maskImagePath: runtime.maskImagePath,
    }
}

export function resolveSeed(value: string | null): string {
    const seed = !value ? createRandomSeed() : Number(value)

    if (!Number.isSafeInteger(seed) || seed < 0) {
        throw new ComfyPromptError('Task seed must be a non-negative safe integer.')
    }

    return String(seed)
}

function createRandomSeed(): number {
    const bytes = crypto.getRandomValues(new Uint8Array(8))
    const view = new DataView(bytes.buffer)
    const maxHighBits = Math.floor(Number.MAX_SAFE_INTEGER / 2 ** 32)
    const high = view.getUint32(0) & maxHighBits

    return high * 2 ** 32 + view.getUint32(4)
}

/*
 * 每個 group 都輸出一個 row，關掉的組靠 enabled: false 表達，不是把它抽掉 ——
 * 這樣 Prompt Stack 的列數與畫面上的 group 一一對應。
 * Task 的 text 永遠原樣保存，只有 row text 會排除 disabled token。
 */
export function serializePrompt(document: TaskApi.TaskPromptDocument): string {
    const lines = document.text.split('\n')

    return JSON.stringify({
        version: 1,
        rows: document.groups.map(group => ({
            enabled: group.enabled,
            label: group.name,
            text: serializeGroupText(
                lines.slice(group.fromLine - 1, group.toLine).join('\n'),
                group.disabledTokenIndexes,
            ),
        })),
        separator: ', ',
    })
}

/*
 * 逗號切段後逐段重組：只有「trim 後非空」的段落才佔一個 index，
 * 被停用的那幾段連同它的逗號一起消失，其餘一字不改。
 */
function serializeGroupText(text: string, disabledTokenIndexes: number[]): string {
    if (disabledTokenIndexes.length === 0) return text

    const disabled = new Set(disabledTokenIndexes)
    const segments = text.split(',')
    const kept: string[] = []
    let tokenIndex = 0

    segments.forEach(segment => {
        const isToken = segment.trim().length > 0
        const skip = isToken && disabled.has(tokenIndex)
        if (isToken) tokenIndex += 1

        if (skip) return
        kept.push(segment)
    })

    return kept.join(',')
}

function isComfyNode(value: unknown): value is ComfyNode {
    if (!value || typeof value !== 'object') {
        return false
    }

    const node = value as Record<string, unknown>

    return typeof node.class_type === 'string'
        && !!node.inputs
        && typeof node.inputs === 'object'
        && !Array.isArray(node.inputs)
}
