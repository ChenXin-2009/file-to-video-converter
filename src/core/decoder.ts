import { CONFIG } from './config'
import { FrameRenderer } from './renderer'

export async function decodeVideoToFile(
  file: File,
  onProgress: (progress: number, status: string) => void
): Promise<void> {
  if (!('VideoDecoder' in window)) {
    throw new Error('浏览器不支持 WebCodecs API，请使用 Chrome 94+ 或 Edge 94+')
  }

  onProgress(0, '加载视频...')
  
  const video = document.createElement('video')
  video.src = URL.createObjectURL(file)
  video.muted = true
  
  await new Promise((resolve, reject) => {
    video.onloadedmetadata = resolve
    video.onerror = () => reject(new Error('视频加载失败'))
  })

  const totalFrames = Math.floor(video.duration * CONFIG.FPS)
  onProgress(10, `准备解码 ${totalFrames} 帧...`)

  const renderer = new FrameRenderer()
  const decodedData: Uint8Array[] = []
  let processedFrames = 0

  video.play()

  for (let i = 0; i < totalFrames; i += CONFIG.FRAME_REPEAT) {
    const time = i / CONFIG.FPS
    video.currentTime = time
    
    await new Promise(resolve => {
      video.onseeked = resolve
    })

    const canvas = new OffscreenCanvas(CONFIG.WIDTH, CONFIG.HEIGHT)
    const ctx = canvas.getContext('2d')!
    ctx.drawImage(video, 0, 0, CONFIG.WIDTH, CONFIG.HEIGHT)
    
    const frame = new VideoFrame(canvas, { timestamp: 0 })
    const data = renderer.decodeFrame(frame)
    decodedData.push(data)
    frame.close()
    
    processedFrames++
    const progress = 10 + (processedFrames / (totalFrames / CONFIG.FRAME_REPEAT)) * 80
    onProgress(progress, `解码中 ${processedFrames}/${Math.ceil(totalFrames / CONFIG.FRAME_REPEAT)}`)
  }

  video.pause()
  URL.revokeObjectURL(video.src)

  onProgress(95, '重建文件...')

  let totalLength = 0
  for (const data of decodedData) {
    totalLength += data.length
  }
  
  const allData = new Uint8Array(totalLength)
  let offset = 0
  for (const data of decodedData) {
    allData.set(data, offset)
    offset += data.length
  }

  const view = new DataView(allData.buffer)
  const nameLen = view.getUint16(0)
  const nameBytes = allData.slice(2, 2 + nameLen)
  const filename = new TextDecoder().decode(nameBytes)
  
  const dataLen = view.getUint32(2 + nameLen)
  const fileData = allData.slice(2 + nameLen + 4, 2 + nameLen + 4 + dataLen)
  
  const storedCrc = view.getUint32(2 + nameLen + 4 + dataLen)
  
  let crc = 0xFFFFFFFF
  for (const byte of fileData) {
    crc ^= byte
    for (let i = 0; i < 8; i++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xEDB88320 : 0)
    }
  }
  const calcCrc = crc ^ 0xFFFFFFFF
  
  if (storedCrc !== calcCrc) {
    console.warn('CRC 校验失败')
  }

  const blob = new Blob([fileData])
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)

  onProgress(100, '完成')
}
