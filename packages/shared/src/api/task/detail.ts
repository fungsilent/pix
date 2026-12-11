import { z } from 'zod'

import { imageResource, imageUsage } from '#shared/contract/image'
import { taskGenerateConfig, taskStatus } from '#shared/contract/task'
import { generatorField } from '#shared/contract/workflow/config'

/* MARK: params */

export const getTaskRequest = z.object({
    taskId: z.uuid(),
})

/* MARK: response */

export const getTaskResponse = z.object({
    id: z.uuid(),
    name: z.string().nullable(),
    status: taskStatus,
    projectId: z.uuid().nullable(),
    errorCode: z.string().nullable(),
    errorMessage: z.string().nullable(),
    pin: z.boolean(),
    discard: z.boolean(),
    createdAt: z.iso.datetime(),
    workflowId: z.uuid(),
    workflow: z.string(),
    workflowRevision: z.number().int().positive(),
    currentWorkflowRevision: z.number().int().positive(),
    /* NOTE: task 所用版本有 mapping 的欄位 */
    workflowFields: z.array(generatorField),
    config: taskGenerateConfig.shape.config,
    lora: taskGenerateConfig.shape.lora,
    prompt: taskGenerateConfig.shape.prompt,
    /* NOTE: 只有 output，依 sortIndex 排序；輸入圖另立欄位，不混進 output 畫廊 */
    images: z.array(imageResource),
    referenceImage: z.object({
        image: imageResource,
        /* NOTE: 這張圖最早被誰用過；使用者剛上傳的圖沒有來源，是 null */
        origin: imageUsage.nullable(),
        mask: imageResource.nullable(),
    }).nullable(),
})

/* MARK: inferred types */

export type GetTaskRequest = z.output<typeof getTaskRequest>
export type GetTaskResponse = z.output<typeof getTaskResponse>
