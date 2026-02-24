export const CONFIG = {
  WIDTH: 854,
  HEIGHT: 480,
  BLOCK_SIZE: 16,
  FPS: 10,
  FRAME_REPEAT: 3,
  
  BITS_PER_CHANNEL: 2,
  LEVELS: 4,
  LEVEL_VALUES: new Uint8Array([16, 80, 160, 235]),
  
  get GRID_W() {
    return Math.floor(this.WIDTH / this.BLOCK_SIZE)
  },
  
  get GRID_H() {
    return Math.floor(this.HEIGHT / this.BLOCK_SIZE)
  },
  
  get BITS_PER_PIXEL() {
    return this.BITS_PER_CHANNEL * 3
  },
  
  get BITS_PER_FRAME() {
    return this.GRID_W * this.GRID_H * this.BITS_PER_PIXEL
  },
  
  get BYTES_PER_FRAME() {
    return Math.floor(this.BITS_PER_FRAME / 8)
  }
} as const
