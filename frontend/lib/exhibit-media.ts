import { ApiError } from './api'
import type { ExhibitFile } from './exhibit'

// Files for the exhibition, made ready in the admin's browser: the server stores what it gets and has no image or
// video tools. A picture goes up whole plus a smaller WebP for the page; a video plus a frame of it as the poster.
const PREVIEW_MAX = 1400
const SVG_MAX = 2400
// Over this a picture is repacked at its full size: phones open it full screen.
const HEAVY = 2 << 20

async function put(blob: Blob): Promise<ExhibitFile> {
  const res = await fetch('/api/v1/admin/exhibit/media', { method: 'POST', body: blob, credentials: 'include' })
  const body = await res.json().catch(() => null)
  if (!res.ok) throw new ApiError(res.status, body?.code ?? 'error', body?.message ?? res.statusText)
  return body as ExhibitFile
}

type Drawable = HTMLImageElement | HTMLVideoElement

function draw(src: Drawable, w: number, h: number, max: number, type: string, quality = 0.86): Promise<Blob> {
  const k = Math.min(1, max / Math.max(w, h))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(w * k)
  canvas.height = Math.round(h * k)
  canvas.getContext('2d')!.drawImage(src, 0, 0, canvas.width, canvas.height)
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('canvas'))), type, quality))
}

// Safari can't write WebP and answers with a PNG: a JPEG is smaller.
async function smaller(src: Drawable, w: number, h: number): Promise<ExhibitFile> {
  let blob = await draw(src, w, h, PREVIEW_MAX, 'image/webp')
  if (blob.type !== 'image/webp') blob = await draw(src, w, h, PREVIEW_MAX, 'image/jpeg')
  return { ...(await put(blob)), w, h }
}

async function loadImage(file: Blob): Promise<HTMLImageElement> {
  const img = new Image()
  img.src = URL.createObjectURL(file)
  await img.decode()
  return img
}

export async function uploadPicture(file: File): Promise<{ media: ExhibitFile; preview: ExhibitFile }> {
  let whole: Blob = file
  let img = await loadImage(file)
  if (file.type === 'image/svg+xml') {
    // The server takes no SVG (it can carry scripts): hang it as a picture, big enough for full screen.
    const k = SVG_MAX / Math.max(img.naturalWidth || 1, img.naturalHeight || 1)
    img.width = Math.round((img.naturalWidth || 1) * k)
    img.height = Math.round((img.naturalHeight || 1) * k)
    whole = await draw(img, img.width, img.height, SVG_MAX, 'image/png')
    img = await loadImage(whole)
  }
  if (whole.size > HEAVY && file.type !== 'image/gif') { // a GIF may move
    const packed = await draw(img, img.naturalWidth, img.naturalHeight, Infinity, 'image/webp', 0.92)
    if (packed.type === 'image/webp' && packed.size < whole.size) whole = packed
  }
  const media = await put(whole)
  return { media, preview: await smaller(img, img.naturalWidth, img.naturalHeight) }
}

export async function uploadVideo(file: File): Promise<{ media: ExhibitFile; preview: ExhibitFile }> {
  const video = document.createElement('video')
  video.muted = true
  video.playsInline = true
  video.preload = 'auto'
  const ready = new Promise<void>((resolve, reject) => {
    video.onseeked = () => resolve()
    video.onerror = () => reject(new Error('video'))
    // A frame from the first third: the very first one is often black.
    video.onloadeddata = () => { video.currentTime = Number.isFinite(video.duration) ? Math.min(3, video.duration / 3) : 0.1 }
  })
  video.src = URL.createObjectURL(file)
  await ready
  const media = await put(file)
  return { media, preview: await smaller(video, video.videoWidth, video.videoHeight) }
}
