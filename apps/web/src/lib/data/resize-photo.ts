import { PhotoType, type PhotoWidth } from '@repo/domain'
import { type StoredFile } from '@repo/mocks'

/*
 * The mock API's stand-in for an image service: the smaller square of a
 * photo, made in the browser. Decoding and scaling run off the main thread
 * (`createImageBitmap`).
 */
export async function resizePhoto(photo: StoredFile, width: PhotoWidth): Promise<StoredFile> {
  const type = PhotoType.safeParse(photo.contentType)
  if (!type.success || typeof OffscreenCanvas === 'undefined') return photo
  const bitmap = await createImageBitmap(new Blob([photo.bytes], { type: type.data }), {
    resizeWidth: width,
    resizeHeight: width,
    resizeQuality: 'high',
  })
  const canvas = new OffscreenCanvas(width, width)
  const context = canvas.getContext('2d')
  if (context === null) {
    bitmap.close()
    return photo
  }
  context.drawImage(bitmap, 0, 0)
  bitmap.close()
  const blob = await canvas.convertToBlob({ type: type.data, quality: 0.82 })
  return { bytes: await blob.arrayBuffer(), contentType: blob.type }
}
