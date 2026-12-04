/* latent 以 8px 為一格，不是 8 的倍數會被 ComfyUI 捨掉 */
export const imageSizeStep = 8

/* 取最接近的 8 的倍數，剛好在中間時往上 */
export function alignImageSize(value: number): number {
    return Math.round(value / imageSizeStep) * imageSizeStep
}
