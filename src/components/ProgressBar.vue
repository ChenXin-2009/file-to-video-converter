<template>
  <div class="progress-container">
    <div class="progress-bar">
      <div class="progress-fill" :style="{ width: progress + '%' }"></div>
    </div>
    <div class="progress-text">
      {{ progress.toFixed(1) }}% - {{ status }}
    </div>
  </div>
</template>

<script setup lang="ts">
defineProps<{
  progress: number
  status: string
}>()
</script>

<style scoped>
.progress-container {
  margin-top: 30px;
}

.progress-bar {
  height: 8px;
  background: #eee;
  border-radius: 4px;
  overflow: hidden;
  margin-bottom: 10px;
}

.progress-fill {
  height: 100%;
  background: linear-gradient(90deg, #667eea, #764ba2);
  transition: width 0.3s;
}

.progress-text {
  text-align: center;
  color: #666;
  font-size: 14px;
}
</style>
