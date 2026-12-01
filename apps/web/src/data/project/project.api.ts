/* shortcut: Project API 還沒有，先用記憶體 mock（重新整理就重置）；PHASE 3 換成 Eden，函式簽名不變 */
import { taskApi } from '#/data/task/task.api'
import { ApiError } from '#/lib/api-client'

export type Project = {
    id: string
    name: string
    taskCount: number
    lastUsedAt: string
}

/* taskId → projectId；不在表裡的是 Unsorted */
export type ProjectMembership = Record<string, string>

const mockNames = [
    'Keqing outfit study', 'Anima workflow lab', 'Night city series', 'Rainy street lighting', 'Portrait upscale test',
    'Hu Tao casual set', 'Night market food', 'Flux LoRA compare', 'Desert ruins concept', 'Inpaint hands fix',
    'Mecha sketch pass', 'Cherry blossom bridge', 'Studio light presets', 'Winter cabin interior', 'Neon portrait grading',
    'Old town night walk', 'Character turnaround', 'Watercolor style probe', 'Sci-fi hallway', 'Ocean cliff sunset',
]

const mock = {
    projects: mockNames.map((name, index) => ({
        id: `mock-project-${index + 1}`,
        name,
        lastUsedAt: new Date(Date.UTC(2026, 10, 30) - index * 3_600_000).toISOString(),
    })),
    membership: {} as ProjectMembership,
    seeding: undefined as Promise<void> | undefined,
}

const delay = () => new Promise(resolve => setTimeout(resolve, 150))

/* 最新的 10 個 task 分進前兩個 Project，一打開就看得到篩選效果 */
function seed() {
    mock.seeding ??= taskApi.list({ limit: 10 }, new AbortController().signal).then(page => {
        page.items.forEach((task, index) => {
            mock.membership[task.id] = mock.projects[index < 5 ? 0 : 1]!.id
        })
    }).catch((error: unknown) => {
        mock.seeding = undefined // 失敗不快取，讓重試重新 seed
        throw error
    })
    return mock.seeding
}

function findProject(id: string) {
    const project = mock.projects.find(item => item.id === id)
    if (!project) throw new ApiError(404, 'PROJECT_NOT_FOUND', 'This project no longer exists.')
    return project
}

function nameTaken(name: string, exceptId?: string) {
    const key = name.trim().toLowerCase()
    return mock.projects.some(project => project.id !== exceptId && project.name.toLowerCase() === key)
}

export const projectApi = {
    async list(): Promise<Project[]> {
        await seed()
        await delay()
        const counts = new Map<string, number>()
        Object.values(mock.membership).forEach(id => counts.set(id, (counts.get(id) ?? 0) + 1))
        return mock.projects.map(project => ({ ...project, taskCount: counts.get(project.id) ?? 0 }))
    },

    async membership(): Promise<ProjectMembership> {
        await seed()
        return { ...mock.membership }
    },

    async create(request: { name: string }): Promise<Project> {
        await delay()
        const name = request.name.trim()
        if (nameTaken(name)) throw new ApiError(409, 'PROJECT_NAME_TAKEN', `A project named “${name}” already exists.`)
        const project = { id: `mock-project-${Date.now()}`, name, lastUsedAt: new Date().toISOString() }
        mock.projects.push(project)
        return { ...project, taskCount: 0 }
    },

    async rename(request: { id: string, name: string }): Promise<Project> {
        await delay()
        const project = findProject(request.id)
        const name = request.name.trim()
        if (nameTaken(name, project.id)) throw new ApiError(409, 'PROJECT_NAME_TAKEN', `A project named “${name}” already exists.`)
        project.name = name
        const taskCount = Object.values(mock.membership).filter(id => id === project.id).length
        return { ...project, taskCount }
    },

    async remove(request: { id: string, tasks: 'keep' | 'delete' }): Promise<void> {
        await delay()
        findProject(request.id)
        mock.projects = mock.projects.filter(project => project.id !== request.id)
        for (const [taskId, projectId] of Object.entries(mock.membership)) {
            if (projectId === request.id) delete mock.membership[taskId]
        }
    },

    async moveTasks(request: { taskIds: string[], projectId: string | null }): Promise<void> {
        await seed()
        await delay()
        if (request.projectId !== null) findProject(request.projectId).lastUsedAt = new Date().toISOString()
        for (const taskId of request.taskIds) {
            if (request.projectId === null) delete mock.membership[taskId]
            else mock.membership[taskId] = request.projectId
        }
    },
}
