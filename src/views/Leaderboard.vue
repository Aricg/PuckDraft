<template>
  <section class="leaderboard">
    <h2>Player Leaderboard</h2>
     <router-link to="/" class="nav-link">Back to Main App</router-link>
    <div class="tabs">
      <button @click="showAll = false" :class="{ selected: !showAll }">Active ({{ rankedPlayers.length }})</button>
      <button @click="showAll = true" :class="{ selected: showAll }">All ({{ rankedAllPlayers.length }})</button>
    </div>
    <ul v-if="shownPlayers.length > 0">
      <li v-for="(player, index) in shownPlayers" :key="player.id">
        <span class="player-info">
          {{ index + 1 }}. {{ player.name }} ({{ player.position }})
        </span>
        <span class="player-stats" v-if="userRole === 'admin'">
          <input type="number" v-model.lazy.number="player.wins" class="stat-input" min="0"> W /
          <input type="number" v-model.lazy.number="player.losses" class="stat-input" min="0"> L
          &nbsp;({{ (calculateWinRatio(player) * 100).toFixed(1) }}%)
        </span>
        <span class="player-stats" v-else>
          - {{ player.wins }}W / {{ player.losses }}L
          ({{ (calculateWinRatio(player) * 100).toFixed(1) }}%)
        </span>
      </li>
    </ul>
    <p v-else>No players to rank.</p>
  </section>
</template>

<script setup>
import { inject, ref, computed } from 'vue';

// Inject necessary data/functions
const rankedPlayers = inject('rankedPlayers');
const rankedAllPlayers = inject('rankedAllPlayers');
const calculateWinRatio = inject('calculateWinRatio');
const userRole = inject('userRole');

const showAll = ref(false);
const shownPlayers = computed(() => showAll.value ? rankedAllPlayers.value : rankedPlayers.value);

</script>

<style scoped>
/* Styles specific to Leaderboard view */
.leaderboard {
  margin: 20px auto;
  max-width: 800px;
  padding: 15px;
  border: 1px solid var(--border-color);
  background-color: var(--section-bg-color);
  border-radius: 5px;
  transition: background-color 0.3s, border-color 0.3s;
}

.tabs {
  display: flex;
  justify-content: center;
  gap: 10px;
}

.tabs button {
  background: none;
  color: var(--text-color);
  border: 1px solid var(--border-color);
}

.tabs button.selected {
  background-color: var(--button-bg-color);
  color: var(--button-text-color);
}

.leaderboard ul {
  list-style: none;
  padding: 0;
  text-align: left;
}

.leaderboard li {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 8px 0;
  border-bottom: 1px solid var(--section-border-color);
}

.player-info {
  text-align: left;
}

.player-stats {
  text-align: right;
  display: flex;
  align-items: center;
}

.stat-input {
  width: 50px;
  text-align: right;
  padding: 2px 5px;
  margin: 0 5px;
  border: 1px solid var(--border-color);
  border-radius: 3px;
  background-color: var(--bg-color);
  color: var(--text-color);
  font-family: inherit;
  font-size: 0.9em;
}

.leaderboard li:last-child {
  border-bottom: none;
}

.nav-link {
  display: block;
  margin-bottom: 15px;
  color: var(--button-bg-color);
  text-decoration: none;
}
.nav-link:hover {
  text-decoration: underline;
}
</style>
