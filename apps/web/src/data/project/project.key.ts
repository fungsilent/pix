export const projectKeys = {
    all: ['projects'] as const,
    list: () => [...projectKeys.all, 'list'] as const,
    membership: () => [...projectKeys.all, 'membership'] as const,
}
