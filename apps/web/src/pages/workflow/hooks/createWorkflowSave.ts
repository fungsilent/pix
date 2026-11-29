import { createMemo, onCleanup } from 'solid-js'

import { t } from '#/lib/i18n'
import {
    toGraphIssues,
    toLoadIssues,
    toMappingIssues,
    toRequirementIssues,
    toSaveIssues,
} from '#/pages/workflow/issue'
import { useWorkflowStore } from '#/pages/workflow/state/store'
import { createIssueSource, issueList } from '#/store/issue'

/* 桌面 Detail 欄與手機膠囊共用：Save、唯讀文案、讀取失敗與問題來源 */
export function createWorkflowSave() {
    const page = useWorkflowStore()
    const detailQuery = page.detailQuery

    const issues = createMemo(() => [
        ...page.state.validationIssues,
        /* 沒有資料的讀取失敗由內容區的 StatusMessage 顯示；這裡只剩背景重新整理失敗 */
        ...toLoadIssues(detailQuery.isError && detailQuery.data ? detailQuery.error : null),
        ...toRequirementIssues({
            isDirty: page.isModified(),
            name: page.selection().name,
            parse: page.graphState().parse,
        }),
        ...toGraphIssues(page.graphState().parse),
        ...toMappingIssues(page.graphState().mappingIssues),
        ...toSaveIssues({
            conflict: page.isConflict(),
            error: page.state.saveError,
            onDismiss: page.dismissSaveError,
        }),
    ])

    const readOnlyLabel = () => {
        if (page.isDeleted()) return t('workflow.readOnlyDeleted')
        if (page.selection().isArchived) return t('workflow.readOnlyArchived')
    }
    const loadFailed = () => page.hasSelection() && !page.isDeleted() && detailQuery.isError && !detailQuery.data
    /* 沒有選取或整個讀取失敗時，畫面上沒有可存的東西，問題也不列 */
    createIssueSource(() => page.hasSelection() && !page.isDeleted() && !loadFailed() ? issues() : [])

    let disposed = false
    onCleanup(() => { disposed = true })

    const submit = async (event: SubmitEvent) => {
        event.preventDefault()

        const submission = page.submit()
        if (!submission) return

        const stillEditing = await submission
        if (!disposed && stillEditing && issues().length > 0) issueList.setOpen(true)
    }

    return {
        readOnlyLabel,
        loadFailed,
        /* 有選取（或載入中）且讀得到時才有 Save 或唯讀文案 */
        showActions: () => (page.hasSelection() || page.isDetailLoading()) && !loadFailed(),
        submit: (event: SubmitEvent) => void submit(event),
    }
}

export type WorkflowSave = ReturnType<typeof createWorkflowSave>
