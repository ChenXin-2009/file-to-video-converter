import { CONFIG } from './config'

export class FrameRenderer {
  private canvas: OffscreenCanvas
  private ctx: OffscreenCanvasRenderingContext2D

  constructor() {
    this.canvas = new OffscreenCanvas(CONFIG.WIDTH, CONFIG.HEIGHT)
    const ctx = this.canvas.getContext('2d')
    if (!ctx) throw new Error('无法创建 Canvas 上下文')
    this.ctx = ctx
  }

  bitsToValues(bits: Uint8Array): Uint8Array {
    const numValues = Math.ceil(bits.length / CONFIG.BITS_PER_CHANNEL)
    const values = new Uint8Array(numValues)
    
    for (let i = 0; i < numValues; i++) {
      let index = 0
      for (let j = 0; j < CONFIG.BITS_PER_CHANNEL; j++) {
        const bitPos = i * CONFIG.BITS_PER_CHANNEL + j
        if (bitPos < bits.length) {
          index = (index << 1) | bits[bitPos]
        }
      }
      values[i] = CONFIG.LEVEL_VALUES[index]
    }
    
    return values
  }

  renderFrame(data: Uint8Array): VideoFrame {
    const bits = new Uint8Array(data.length * 8)
    for (let i = 0; i < data.length; i++) {
      for (let j = 0; j < 8; j++) {
        bits[i * 8 + j] = (data[i] >> (7 - j)) & 1
      }
    }

    const totalBits = CONFIG.GRID_H * CONFIG.GRID_W * CONFIG.BITS_PER_PIXEL
    const paddedBits = new Uint8Array(totalBits)
    paddedBits.set(bits.slice(0, totalBits))

    const colorValues = this.bitsToValues(paddedBits)
    
    const imageData = this.ctx.createImageData(CONFIG.WIDTH, CONFIG.HEIGHT)
    const pixels = imageData.data

    let valueIdx = 0
    for (let row = 0; row < CONFIG.GRID_H; row++) {
      for (let col = 0; col < CONFIG.GRID_W; col++) {
        const r = colorValues[valueIdx++]
        const g = colorValues[valueIdx++]
        const b = colorValues[valueIdx++]

        for (let dy = 0; dy < CONFIG.BLOCK_SIZE; dy++) {
          for (let dx = 0; dx < CONFIG.BLOCK_SIZE; dx++) {
            const y = row * CONFIG.BLOCK_SIZE + dy
            const x = col * CONFIG.BLOCK_SIZE + dx
            if (y < CONFIG.HEIGHT && x < CONFIG.WIDTH) {
              const idx = (y * CONFIG.WIDTH + x) * 4
              pixels[idx] = b
              pixels[idx + 1] = g
              pixels[idx + 2] = r
              pixels[idx + 3] = 255
            }
          }
        }
      }
    }

    this.ctx.putImageData(imageData, 0, 0)
    
    return new VideoFrame(this.canvas, {
      timestamp: 0,
      duration: 1000000 / CONFIG.FPS
    })
  }

  valuesToBits(values: Uint8Array): Uint8Array {
    const bits = new Uint8Array(values.length * CONFIG.BITS_PER_CHANNEL)
    
    for (let i = 0; i < values.length; i++) {
      let minDist = 256
      let bestIdx = 0
      
      for (let j = 0; j < CONFIG.LEVELS; j++) {
        const dist = Math.abs(values[i] - CONFIG.LEVEL_VALUES[j])
        if (dist < minDist) {
          minDist = dist
          bestIdx = j
        }
      }
      
      for (let j = 0; j < CONFIG.BITS_PER_CHANNEL; j++) {
        bits[i * CONFIG.BITS_PER_CHANNEL + j] = (bestIdx >> (CONFIG.BITS_PER_CHANNEL - 1 - j)) & 1
      }
    }
    
    return bits
  }

  decodeFrame(frame: VideoFrame): Uint8Array {
    this.canvas.width = frame.displayWidth
    this.canvas.height = frame.displayHeight
    this.ctx.drawImage(frame, 0, 0)
    
    const imageData = this.ctx.getImageData(0, 0, CONFIG.WIDTH, CONFIG.HEIGHT)
    const pixels = imageData.data

    const margin = Math.floor(CONFIG.BLOCK_SIZE / 4)
    const inner = CONFIG.BLOCK_SIZE - 2 * margin
    const values: number[] = []

    for (let row = 0; row < CONFIG.GRID_H; row++) {
      for (let col = 0; col < CONFIG.GRID_W; col++) {
        const sums = [0, 0, 0]
        
        for (let dy = margin; dy < margin + inner; dy++) {
          for (let dx = margin; dx < margin + inner; dx++) {
            const y = row * CONFIG.BLOCK_SIZE + dy
            const x = col * CONFIG.BLOCK_SIZE + dx
            if (y < CONFIG.HEIGHT && x < CONFIG.WIDTH) {
              const idx = (y * CONFIG.WIDTH + x) * 4
              sums[0] += pixels[idx + 2]
              sums[1] += pixels[idx + 1]
              sums[2] += pixels[idx]
            }
          }
        }
        
        const count = inner * inner
        values.push(Math.round(sums[0] / count))
        values.push(Math.round(sums[1] / count))
        values.push(Math.round(sums[2] / count))
      }
    }

    const bits = this.valuesToBits(new Uint8Array(values))
    const bytes = new Uint8Array(Math.floor(bits.length / 8))
    
    for (let i = 0; i < bytes.length; i++) {
      let byte = 0
      for (let j = 0; j < 8; j++) {
        byte = (byte << 1) | bits[i * 8 + j]
      }
      bytes[i] = byte
    }
    
    return bytes
  }
}
