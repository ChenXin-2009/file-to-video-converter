<template>
  <div class="container">
    <div class="card">
      <h1>文件 ⇄ 视频转换器</h1>
      
      <div class="tabs">
        <button 
          :class="{ active: mode === 'encode' }" 
          @click="mode = 'encode'"
        >
          编码
        </button>
        <button 
          :class="{ active: mode === 'decode' }" 
          @click="mode = 'decode'"
        >
          解码
        </button>
      </div>

      <FileUpload 
        :mode="mode"
        @file-selected="handleFileSelected"
      />

      <ProgressBar 
        v-if="processing"
        :progress="progress"
        :status="status"
      />

      <div v-if="error" class="error">
        {{ error }}
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import FileUpload from './components/FileUpload.vue'
import ProgressBar from './components/ProgressBar.vue'
import { encodeFileToVideo } from './core/encoder'
import { decodeVideoToFile } from './core/decoder'

const mode = ref<'encode' | 'decode'>('encode')
const processing = ref(false)
const progress = ref(0)
const status = ref('')
const error = ref('')

async function handleFileSelected(file: File) {
  processing.value = true
  progress.value = 0
  error.value = ''

  try {
    if (mode.value === 'encode') {
      await encodeFileToVideo(file, (p, s) => {
        progress.value = p
        status.value = s
      })
    } else {
      await decodeVideoToFile(file, (p, s) => {
        progress.value = p
        status.value = s
      })
    }
  } catch (e) {
    error.value = e instanceof Error ? e.message : '处理失败'
  } finally {
    processing.value = false
  }
}
</script>

<style scoped>
.container {
  width: 100%;
  max-width: 600px;
  padding: 20px;
}

.card {
  background: white;
  border-radius: 16px;
  padding: 40px;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
}

h1 {
  text-align: center;
  color: #333;
  margin-bottom: 30px;
  font-size: 28px;
}

.tabs {
  display: flex;
  gap: 10px;
  margin-bottom: 30px;
}

.tabs button {
  flex: 1;
  padding: 12px;
  border: 2px solid #667eea;
  background: white;
  color: #667eea;
  border-radius: 8px;
  font-size: 16px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.3s;
}

.tabs button:hover {
  background: #f0f0f0;
}

.tabs button.active {
  background: #667eea;
  color: white;
}

.error {
  margin-top: 20px;
  padding: 15px;
  background: #fee;
  border: 1px solid #fcc;
  border-radius: 8px;
  color: #c33;
  text-align: center;
}
</style>
