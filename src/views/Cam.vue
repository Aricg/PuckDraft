<template>
  <div class="cam-container">
    <FishTank />
  </div>
</template>

<script setup>
import FishTank from '../components/FishTank.vue';
</script>

<style scoped>
.cam-container {
  max-width: 800px;
  margin: 0 auto;
  padding: 20px;
  text-align: center;
}
</style>
