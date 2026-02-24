"""
文件-视频互转工具 - RS纠错版
用法:
    python file2video.py encode <文件>
    python file2video.py decode <视频>
"""
import sys
import os
import struct
import zlib
import subprocess
import time
import threading
import queue
import numpy as np

try:
    from reedsolo import RSCodec
    HAS_RS = True
except ImportError:
    HAS_RS = False

# 配置
WIDTH, HEIGHT = 854, 480
BLOCK_SIZE = 16
FPS = 10
FRAME_REPEAT = 3

# 颜色: 每通道 2 bits = 4 级
BITS_PER_CHANNEL = 2
LEVELS = 4
LEVEL_VALUES = np.array([16, 80, 160, 235], dtype=np.uint8)

# 数据区
GRID_W = WIDTH // BLOCK_SIZE
GRID_H = HEIGHT // BLOCK_SIZE
BITS_PER_PIXEL = BITS_PER_CHANNEL * 3
BITS_PER_FRAME = GRID_W * GRID_H * BITS_PER_PIXEL
BYTES_PER_FRAME = BITS_PER_FRAME // 8

# RS纠错: 每255字节加32字节纠错码，可纠正16字节错误
RS_NSYM = 32
RS_DATA = 223  # 255 - 32


class PerfStats:
    def __init__(self, name):
        self.name = name
        self.start_time = None
        self.total_frames = 0
        
    def start(self):
        self.start_time = time.perf_counter()
        
    def frame_done(self, n=1):
        self.total_frames += n
        
    def elapsed(self):
        return time.perf_counter() - self.start_time
    
    def fps(self):
        elapsed = self.elapsed()
        return self.total_frames / elapsed if elapsed > 0 else 0
    
    def report(self):
        elapsed = self.elapsed()
        print(f"\n[性能统计] {self.name}")
        print(f"  总帧数: {self.total_frames}")
        print(f"  总耗时: {elapsed:.2f}s")
        print(f"  平均FPS: {self.fps():.1f}")


def bits_to_values(bits):
    """bits -> 颜色值"""
    n = len(bits)
    pad = (BITS_PER_CHANNEL - n % BITS_PER_CHANNEL) % BITS_PER_CHANNEL
    if pad:
        bits = np.concatenate([bits, np.zeros(pad, dtype=np.uint8)])
    
    bits = bits.reshape(-1, BITS_PER_CHANNEL)
    indices = np.zeros(len(bits), dtype=np.uint8)
    for i in range(BITS_PER_CHANNEL):
        indices += bits[:, i].astype(np.uint8) << (BITS_PER_CHANNEL - 1 - i)
    
    return LEVEL_VALUES[indices]


def values_to_bits(values):
    """颜色值 -> bits"""
    diff = np.abs(values.reshape(-1, 1).astype(np.int16) - LEVEL_VALUES.astype(np.int16))
    indices = np.argmin(diff, axis=1)
    
    bits = []
    for idx in indices:
        for i in range(BITS_PER_CHANNEL - 1, -1, -1):
            bits.append((idx >> i) & 1)
    return bits


def render_frame(data):
    """渲染一帧"""
    bits = np.unpackbits(np.frombuffer(data, dtype=np.uint8))
    
    n_bits = GRID_H * GRID_W * BITS_PER_PIXEL
    if len(bits) < n_bits:
        bits = np.concatenate([bits, np.zeros(n_bits - len(bits), dtype=np.uint8)])
    else:
        bits = bits[:n_bits]
    
    color_values = bits_to_values(bits)
    rgb = color_values.reshape(GRID_H, GRID_W, 3)
    
    expanded = np.kron(rgb, np.ones((BLOCK_SIZE, BLOCK_SIZE, 1), dtype=np.uint8))
    
    frame = np.zeros((HEIGHT, WIDTH, 3), dtype=np.uint8)
    h, w = min(expanded.shape[0], HEIGHT), min(expanded.shape[1], WIDTH)
    frame[:h, :w] = expanded[:h, :w]
    
    return frame


def decode_frame(frame):
    """解码一帧"""
    margin = BLOCK_SIZE // 4
    inner = BLOCK_SIZE - 2 * margin
    
    values = []
    for row in range(GRID_H):
        y0 = row * BLOCK_SIZE + margin
        for col in range(GRID_W):
            x0 = col * BLOCK_SIZE + margin
            block = frame[y0:y0+inner, x0:x0+inner]
            for c in range(3):
                avg = np.mean(block[:, :, c])
                values.append(int(avg))
    
    bits = values_to_bits(np.array(values, dtype=np.uint8))
    n = (len(bits) // 8) * 8
    return np.packbits(np.array(bits[:n], dtype=np.uint8)).tobytes()


def writer_thread(proc, frame_queue, stats):
    while True:
        item = frame_queue.get()
        if item is None:
            break
        proc.stdin.write(item)
        stats.frame_done()
    proc.stdin.close()


def encode(input_file, output_video):
    """编码"""
    stats = PerfStats("编码")
    stats.start()
    
    filename = os.path.basename(input_file)
    with open(input_file, 'rb') as f:
        data = f.read()
    
    print(f"[信息] 文件: {filename} ({len(data):,} bytes)")
    
    # 打包
    name_bytes = filename.encode('utf-8')
    packet = struct.pack('>H', len(name_bytes)) + name_bytes
    packet += struct.pack('>I', len(data)) + data
    packet += struct.pack('>I', zlib.crc32(data) & 0xFFFFFFFF)
    
    # RS编码
    if HAS_RS:
        rs = RSCodec(RS_NSYM)
        encoded = bytes(rs.encode(packet))
        print(f"[信息] RS编码: {len(packet)} -> {len(encoded)} bytes (+{100*(len(encoded)-len(packet))//len(packet)}%)")
    else:
        encoded = packet
        print("[警告] 未安装reedsolo，无纠错")
    
    # 分帧
    frames_data = [encoded[i:i+BYTES_PER_FRAME] for i in range(0, len(encoded), BYTES_PER_FRAME)]
    total = len(frames_data)
    
    print(f"[信息] 每帧: {BYTES_PER_FRAME} bytes, 总帧: {total}")
    print(f"[信息] 视频时长: {total * FRAME_REPEAT / FPS:.1f}s")
    
    os.makedirs(os.path.dirname(output_video) or '.', exist_ok=True)
    
    cmd = [
        'ffmpeg', '-y', '-hide_banner', '-loglevel', 'error',
        '-f', 'rawvideo', '-pix_fmt', 'bgr24',
        '-s', f'{WIDTH}x{HEIGHT}', '-r', str(FPS),
        '-i', '-',
        '-c:v', 'libx264', '-preset', 'fast', '-crf', '18',
        '-pix_fmt', 'yuv420p',
        output_video
    ]
    
    try:
        proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    except FileNotFoundError:
        print("[错误] 未找到FFmpeg")
        return
    
    frame_queue = queue.Queue(maxsize=32)
    writer = threading.Thread(target=writer_thread, args=(proc, frame_queue, stats))
    writer.start()
    
    for i, fd in enumerate(frames_data):
        # 补齐到帧大小
        if len(fd) < BYTES_PER_FRAME:
            fd = fd + b'\x00' * (BYTES_PER_FRAME - len(fd))
        
        frame = render_frame(fd)
        frame_bytes = memoryview(frame)
        
        for _ in range(FRAME_REPEAT):
            frame_queue.put(frame_bytes)
        
        if (i + 1) % 20 == 0 or i == total - 1:
            fps = stats.fps() if stats.total_frames > 0 else 0
            print(f"\r[进度] {i+1}/{total} ({100*(i+1)//total}%) | {fps:.1f} FPS", end='', flush=True)
    
    frame_queue.put(None)
    writer.join()
    proc.wait()
    
    stats.report()
    print(f"[完成] {output_video}")


def decode(input_video, output_dir='.'):
    """解码"""
    import cv2
    
    stats = PerfStats("解码")
    stats.start()
    
    cap = cv2.VideoCapture(input_video)
    if not cap.isOpened():
        print(f"[错误] 无法打开: {input_video}")
        return None
    
    total = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    print(f"[信息] 视频帧数: {total}")
    
    all_data = b''
    frame_idx = 0
    
    while True:
        ret, frame = cap.read()
        if not ret:
            break
        
        if frame_idx % FRAME_REPEAT == 0:
            data = decode_frame(frame)
            all_data += data
        
        stats.frame_done()
        frame_idx += 1
        
        if frame_idx % 30 == 0 or frame_idx == total:
            print(f"\r[进度] {frame_idx}/{total} ({100*frame_idx//total}%)", end='', flush=True)
    
    cap.release()
    print()
    
    # RS解码
    if HAS_RS:
        rs = RSCodec(RS_NSYM)
        try:
            decoded = bytes(rs.decode(all_data)[0])
            print(f"[信息] RS解码成功")
        except Exception as e:
            print(f"[警告] RS解码失败: {e}")
            decoded = all_data
    else:
        decoded = all_data
    
    try:
        name_len = struct.unpack('>H', decoded[:2])[0]
        filename = decoded[2:2+name_len].decode('utf-8')
        
        offset = 2 + name_len
        data_len = struct.unpack('>I', decoded[offset:offset+4])[0]
        offset += 4
        file_data = decoded[offset:offset+data_len]
        
        offset += data_len
        stored_crc = struct.unpack('>I', decoded[offset:offset+4])[0]
        calc_crc = zlib.crc32(file_data) & 0xFFFFFFFF
        
        if stored_crc != calc_crc:
            print(f"[警告] CRC失败")
        else:
            print(f"[OK] CRC通过")
        
        os.makedirs(output_dir, exist_ok=True)
        output_path = os.path.join(output_dir, filename)
        with open(output_path, 'wb') as f:
            f.write(file_data)
        
        stats.report()
        print(f"[完成] {output_path} ({len(file_data):,} bytes)")
        return output_path
        
    except Exception as e:
        print(f"[错误] {e}")
        return None


def main():
    if len(sys.argv) < 3:
        print(__doc__)
        print(f"\n[配置] {WIDTH}x{HEIGHT}, {BLOCK_SIZE}px块, {LEVELS}级色")
        print(f"  每帧: {BYTES_PER_FRAME} bytes")
        print(f"  RS纠错: {'已启用' if HAS_RS else '未安装 (pip install reedsolo)'}")
        return
    
    cmd = sys.argv[1]
    if cmd == 'encode':
        output = sys.argv[3] if len(sys.argv) > 3 else f"data/output/{os.path.splitext(os.path.basename(sys.argv[2]))[0]}_encoded.mp4"
        encode(sys.argv[2], output)
    elif cmd == 'decode':
        decode(sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else 'data/output')
    else:
        print(f"未知命令: {cmd}")


if __name__ == '__main__':
    main()
