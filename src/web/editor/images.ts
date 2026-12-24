import type { Bytes } from '../../core/sync/files.ts'

const LONGEST_SIDE = 1600
const SMALL = 300_000

/** Shrinks photos so notes stay quick to sync. Small images are kept exactly as they are. */
export async function prepareImage(file: Blob): Promise<{ name: string; data: Bytes }> {
  const id = `${new Date().toISOString().slice(0, 10)}-${crypto.randomUUID().slice(0, 8)}`
  const kept = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp' }[file.type]
  if (kept && (file.size <= SMALL || kept === 'gif')) {
    return { name: `${id}.${kept}`, data: new Uint8Array(await file.arrayBuffer()) }
  }
  let picture: ImageBitmap
  try {
    picture = await createImageBitmap(file)
  } catch {
    throw new Error('This image can’t be opened here. Try a JPEG or PNG.')
  }
  const scale = Math.min(1, LONGEST_SIDE / Math.max(picture.width, picture.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(picture.width * scale)
  canvas.height = Math.round(picture.height * scale)
  const context = canvas.getContext('2d')!
  context.fillStyle = '#fff' // JPEG has no transparency
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(picture, 0, 0, canvas.width, canvas.height)
  picture.close()
  const small = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85))
  if (!small) throw new Error('This image can’t be opened here. Try a smaller one.')
  return { name: `${id}.jpg`, data: new Uint8Array(await small.arrayBuffer()) }
}
