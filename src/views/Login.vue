<template>
  <div class="login-container">
    <img src="/FNHL.jpg" alt="FNHL Logo" class="logo">
    <h1>FNHL beer league</h1>
    <a href="/auth/google" class="google-button"><img src="/google.svg" alt="" width="18" height="18">Sign in with Google</a>
    <p v-if="googleFailed" class="error-message">Google sign-in did not work. Please try again.</p>
    <form class="login-form" @submit.prevent="handleLogin">
      <input type="password" v-model="password" placeholder="Admin password" autocomplete="current-password" />
      <div class="login-buttons">
        <button type="submit">Login as Admin</button>
      </div>
      <p v-if="error" class="error-message">{{ error }}</p>
    </form>
    <p><a href="/privacy">Privacy policy</a> · <a href="/terms">Terms of service</a></p>
  </div>
</template>

<script setup>
import { ref, inject } from 'vue';
import { useRoute } from 'vue-router';

const password = ref('');
const error = ref('');
const googleFailed = useRoute().query.error === 'google';
const loginAdmin = inject('loginAdmin'); // From App.vue

const handleLogin = async () => {
  try {
    const success = await loginAdmin(password.value);
    error.value = success ? '' : 'Incorrect password.';
  } catch (err) {
    error.value = 'Could not log in. Please try again.';
    console.error("Login failed:", err);
  }
};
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

.login-form {
  margin-top: 40px;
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

.login-form input {
  padding: 10px;
  font-size: 1rem;
  width: 250px;
  margin-bottom: 15px;
  border: 1px solid var(--border-color);
  border-radius: 4px;
}

.login-buttons button {
  padding: 10px 20px;
  margin: 0 10px;
  font-size: 1rem;
  cursor: pointer;
  background-color: var(--button-bg-color);
  color: var(--button-text-color);
  border: none;
  border-radius: 4px;
}

.login-buttons button:hover {
    background-color: var(--button-hover-bg-color);
}

.error-message {
  color: red;
  margin-top: 10px;
}
</style>
