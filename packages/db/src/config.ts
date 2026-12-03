import { loadPackageConfig } from '@pix/env'

export function loadConfig() {
    return loadPackageConfig(['packages', 'db'])
}