<template>
  <!-- The server decides who is an admin: without its answer nothing is shown. -->
  <section v-if="allowed" class="fish-tank">
    <h2>Fish Tank</h2>
    <img v-if="online && visible" ref="picture" :src="source" alt="Live fish tank" @error="retry" />
    <p v-else>The fish tank camera is offline.</p>
  </section>
</template>

<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue';
import { apiFetch } from '../utils/api.js';

const allowed = ref(false);
const online = ref(false);
const visible = ref(!document.hidden);
const picture = ref(null);
const source = ref('/api/cam/live');
let statusTimer = null;
let retryTimer = null;

const checkStatus = async () => {
  if (document.hidden) return;
  try {
    const response = await apiFetch('/api/cam/live/status');
    allowed.value = response.ok;
    online.value = response.ok && (await response.json()).online;
  } catch {
    online.value = false;
  }
};

// A new address makes the browser connect again.
const retry = () => {
  clearTimeout(retryTimer);
  retryTimer = setTimeout(() => { source.value = `/api/cam/live?again=${Date.now()}`; }, 3000);
};

// Removing a picture does not always end its connection; emptying its address does.
const disconnect = () => picture.value?.removeAttribute('src');

// Hidden tabs do not watch, so the camera can slow down.
const onVisibility = () => {
  if (document.hidden) disconnect();
  visible.value = !document.hidden;
  checkStatus();
};

onMounted(() => {
  checkStatus();
  statusTimer = setInterval(checkStatus, 10000);
  document.addEventListener('visibilitychange', onVisibility);
});

onBeforeUnmount(() => {
  clearInterval(statusTimer);
  clearTimeout(retryTimer);
  document.removeEventListener('visibilitychange', onVisibility);
  disconnect();
});
</script>

<style scoped>
.fish-tank {
  margin-bottom: 40px;
}

.fish-tank img {
  display: block;
  width: 100%;
  aspect-ratio: 4 / 3;
  border: 1px solid #ccc;
}
</style>
