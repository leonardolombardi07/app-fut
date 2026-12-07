/** Pictures larger than this are refused before decoding: no phone photo comes near it. */
const largestFile = 40 * 1024 * 1024

/** Enough to crop a sharp 512px square from any part of it, and light to redraw while dragging. */
const longestSide = 2048

export type DecodeProblem = 'notImage' | 'tooBig'

/** Upright as its camera meant it (EXIF orientation), and shrunk to `longestSide`. */
export async function decodePicture(file: Blob): Promise<ImageBitmap | { problem: DecodeProblem }> {
  if (file.type !== '' && !file.type.startsWith('image/')) return { problem: 'notImage' }
  if (file.size > largestFile) return { problem: 'tooBig' }
  let picture: ImageBitmap
  try {
    picture = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    return { problem: 'notImage' }
  }
  const scale = longestSide / Math.max(picture.width, picture.height)
  if (scale >= 1) return picture
  try {
    const smaller = await createImageBitmap(picture, {
      resizeWidth: Math.round(picture.width * scale),
      resizeHeight: Math.round(picture.height * scale),
      resizeQuality: 'high',
    })
    picture.close()
    return smaller
  } catch {
    return picture
  }
}

export function pictureIn(data: DataTransfer | null): File | undefined {
  return [...(data?.files ?? [])].find((file) => file.type.startsWith('image/'))
}
