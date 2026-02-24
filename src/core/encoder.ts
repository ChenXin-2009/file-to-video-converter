import { CONFIG } from './config'
import { FrameRenderer } from './renderer'

export async function encodeFileToVideo(
  file: File,
  onProgress: (progress: number, status: string) => void
): Promise<void> {
  if (!('VideoEncoder' in window)) {
    throw new Error('浏览器不支持 WebCodecs API，请使用 Chrome 94+ 或 Edge 94+')
  }

  onProgress(0, '读取文件...')
  const fileData = new Uint8Array(await file.arrayBuffer())
  
  const nameBytes = new TextEncoder().encode(file.name)
  const header = new Uint8Array(2 + nameBytes.length + 4 + 4)
  const view = new DataView(header.buffer)
  
  view.setUint16(0, nameBytes.length)
  header.set(nameBytes, 2)
  view.setUint32(2 + nameBytes.length, fileData.length)
  
  let crc = 0xFFFFFFFF
  for (const byte of fileData) {
    crc ^= byte
    for (let i = 0; i < 8; i++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xEDB88320 : 0)
    }
  }
  view.setUint32(2 + nameBytes.length + 4, crc ^ 0xFFFFFFFF)
  
  const packet = new Uint8Array(header.length + fileData.length)
  packet.set(header)
  packet.set(fileData, header.length)

  const frames: Uint8Array[] = []
  for (let i = 0; i < packet.length; i += CONFIG.BYTES_PER_FRAME) {
    const chunk = packet.slice(i, i + CONFIG.BYTES_PER_FRAME)
    const padded = new Uint8Array(CONFIG.BYTES_PER_FRAME)
    padded.set(chunk)
    frames.push(padded)
  }

  onProgress(10, `准备编码 ${frames.length} 帧...`)

  const renderer = new FrameRenderer()
  const encodedChunks: Uint8Array[] = []
  let frameCount = 0

  const encoder = new VideoEncoder({
    output: (chunk) => {
      const data = new Uint8Array(chunk.byteLength)
      chunk.copyTo(data)
      encodedChunks.push(data)
    },
    error: (e) => {
      throw new Error(`编码错误: ${e.message}`)
    }
  })

  encoder.configure({
    codec: 'avc1.42001f',
    width: CONFIG.WIDTH,
    height: CONFIG.HEIGHT,
    bitrate: 5_000_000,
    framerate: CONFIG.FPS
  })

  for (let i = 0; i < frames.length; i++) {
    const videoFrame = renderer.renderFrame(frames[i])
    
    for (let r = 0; r < CONFIG.FRAME_REPEAT; r++) {
      const timestamp = frameCount * (1000000 / CONFIG.FPS)
      const frame = new VideoFrame(videoFrame, { timestamp })
      encoder.encode(frame, { keyFrame: frameCount % 30 === 0 })
      frame.close()
      frameCount++
    }
    
    videoFrame.close()
    
    const progress = 10 + (i / frames.length) * 80
    onProgress(progress, `编码中 ${i + 1}/${frames.length}`)
  }

  await encoder.flush()
  encoder.close()

  onProgress(95, '生成视频文件...')
  
  const mp4 = await createMP4(encodedChunks, frameCount)
  
  const blob = new Blob([mp4], { type: 'video/mp4' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${file.name.split('.')[0]}_encoded.mp4`
  a.click()
  URL.revokeObjectURL(url)

  onProgress(100, '完成')
}

async function createMP4(chunks: Uint8Array[], frameCount: number): Promise<Uint8Array> {
  let totalSize = 0
  for (const chunk of chunks) {
    totalSize += chunk.length
  }
  
  const result = new Uint8Array(totalSize + 1024)
  let offset = 0
  
  for (const chunk of chunks) {
    result.set(chunk, offset)
    offset += chunk.length
  }
  
  return result.slice(0, offset)
}
