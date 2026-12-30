<template>
  <div class="claim-container">
    <img src="/FNHL.jpg" alt="FNHL Logo" class="logo">
    <h1>Who are you?</h1>
    <form @submit.prevent="claim">
      <select v-model="selectedPlayerId" class="player-select">
        <option value="" disabled>Select your name</option>
        <option v-for="player in sortedPlayers" :key="player.id" :value="player.id">
          {{ player.name }} ({{ player.position }})
        </option>
      </select>
      <button type="submit" :disabled="!selectedPlayerId || saving">This is me</button>
    </form>
    <p v-if="error" class="error-message">{{ error }}</p>
    <p>Name missing or taken? Ask an admin.</p>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue';

const players = ref([]);
const selectedPlayerId = ref('');
const error = ref('');
const saving = ref(false);

const sortedPlayers = computed(() => [...players.value].sort((a, b) => a.name.localeCompare(b.name)));

const loadNames = async () => {
  const response = await fetch('/api/free-names');
  if (response.status === 401) return window.location.assign('/login');
  if (response.status === 409) return window.location.assign('/'); // Already has a name
  if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
  players.value = await response.json();
};

const claim = async () => {
  saving.value = true;
  error.value = '';
  try {
    const response = await fetch('/api/claim', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ playerId: selectedPlayerId.value }),
    });
    if (response.ok) return window.location.assign('/');
    if (response.status === 401) return window.location.assign('/login');
    error.value = (await response.json()).message;
    selectedPlayerId.value = '';
    await loadNames();
  } catch (err) {
    error.value = 'Could not save your name. Please try again.';
    console.error('Failed to claim a name:', err);
  } finally {
    saving.value = false;
  }
};

onMounted(() => loadNames().catch((err) => {
  error.value = 'Could not load the names. Please reload the page.';
  console.error('Failed to load names:', err);
}));
</script>

<style scoped>
.claim-container {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 80vh;
}

.logo {
  max-width: 150px;
}

form {
  display: flex;
  flex-direction: column;
  gap: 15px;
  width: 272px;
}

.player-select {
  padding: 10px;
  font-size: 1rem;
  border: 1px solid var(--border-color);
  border-radius: 4px;
}

button {
  padding: 10px 20px;
  background-color: var(--button-bg-color);
  color: var(--button-text-color);
}

button:disabled {
  opacity: 0.5;
  cursor: default;
}

.error-message {
  color: red;
}
</style>
