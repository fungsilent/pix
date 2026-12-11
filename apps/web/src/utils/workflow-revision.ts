import { t } from '#/lib/i18n'

import type { WorkflowApi } from '@pix/shared'
import type { SelectOption } from '#/components/field'

/* Revision Select 的選項：目前版本標 info「latest」，舊版標 neutral task 數 */
export function toRevisionOptions(
    revisions: WorkflowApi.GetWorkflowResponse['revisions'],
    current: number | undefined,
): SelectOption[] {
    return revisions.map(item => {
        const latest = item.revision === current
        return {
            value: `${item.revision}`,
            label: `${item.revision}`,
            badge: latest ? t('workflow.revision.latest') : t('workflow.revision.tasks', { count: item.taskCount }),
            badgeTone: latest ? 'info' : 'neutral',
        }
    })
}
