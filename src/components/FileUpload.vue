<template>
  <div 
    class="upload-area"
    :class="{ dragging }"
    @drop.prevent="handleDrop"
    @dragover.prevent="dragging = true"
    @dragleave.prevent="dragging = false"
    @click="triggerFileInput"
  >
    <input 
      ref="fileInput"
      type="file" 
      :accept="acceptTypes"
      @change="handleFileInput"
      style="display: none"
    >
    
    <div class="upload-icon">📁</div>
    <div class="upload-text">
      {{ uploadText }}
    </div>
    <div class="upload-hint">
      或点击选择文件
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'

const props = defineProps<{
  mode: 'encode' | 'decode'
}>()

const emit = defineEmits<{
  fileSelected: [file: File]
}>()

const fileInput = ref<HTMLInputElement>()
const dragging = ref(false)

const acceptTypes = computed(() => 
  props.mode === 'encode' ? '*' : 'video/*'
)

const uploadText = computed(() => 
  props.mode === 'encode' 
    ? '拖拽文件到这里进行编码' 
    : '拖拽视频到这里进行解码'
)

function triggerFileInput() {
  fileInput.value?.click()
}

function handleFileInput(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (file) {
    emit('fileSelected', file)
  }
}

function handleDrop(e: DragEvent) {
  dragging.value = false
  const file = e.dataTransfer?.files[0]
  if (file) {
    emit('fileSelected', file)
  }
}
</script>

<style scoped>
.upload-area {
  border: 3px dashed #ddd;
  border-radius: 12px;
  padding: 60px 20px;
  text-align: center;
  cursor: pointer;
  transition: all 0.3s;
  background: #fafafa;
}

.upload-area:hover,
.upload-area.dragging {
  border-color: #667eea;
  background: #f0f4ff;
}

.upload-icon {
  font-size: 64px;
  margin-bottom: 20px;
}

.upload-text {
  font-size: 18px;
  color: #333;
  margin-bottom: 10px;
  font-weight: 500;
}

.upload-hint {
  font-size: 14px;
  color: #999;
}
</style>
