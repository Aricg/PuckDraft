import { createApp } from 'vue';
import App from './App.vue';
import router from './router'; // Import the router

// Ask the server who is logged in, before the router and App.vue read it from localStorage.
const syncLogin = async () => {
  try {
    const response = await fetch('/api/me');
    if (!response.ok) return;
    const { role, player } = await response.json();
    if (role) {
      localStorage.setItem('isAuthenticated', 'true');
      localStorage.setItem('userRole', role);
      localStorage.setItem('loggedInUser', JSON.stringify(player || { name: 'Admin', id: 'admin' }));
    } else {
      ['isAuthenticated', 'userRole', 'loggedInUser'].forEach(key => localStorage.removeItem(key));
    }
  } catch (error) {
    console.error('Failed to check the login:', error);
  }
};

syncLogin().then(() => {
  const app = createApp(App);
  app.use(router); // Tell the app to use the router
  app.mount('#app');
});
