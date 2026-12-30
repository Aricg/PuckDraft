<template>
  <div class="login-container">
    <img src="/FNHL.jpg" alt="FNHL Logo" class="logo">
    <h1>FNHL beer league</h1>
    <a href="/auth/google" class="google-button"><img src="/google.svg" alt="" width="18" height="18">Sign in with Google</a>
    <p v-if="googleFailed" class="error-message">Google sign-in did not work. Please try again.</p>
    <p><a href="/privacy">Privacy policy</a> · <a href="/terms">Terms of service</a></p>
  </div>
</template>

<script setup>
import { useRoute } from 'vue-router';

const googleFailed = useRoute().query.error === 'google';
</script>

<style scoped>
.google-button {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  padding: 10px 16px;
  border: 1px solid #747775;
  border-radius: 4px;
  background: #fff;
  color: #1f1f1f;
  font-weight: 500;
  text-decoration: none;
}

.google-button:hover {
  background: #f2f2f2;
}

.login-container {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 80vh;
  text-align: center;
}

.logo {
  max-width: 150px;
  margin-bottom: 20px;
}

.error-message {
  color: red;
  margin-top: 10px;
}
</style>
