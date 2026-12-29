// fetch for the app's own API. When the server no longer accepts the login,
// it tells App.vue, which goes back to the login page.
export const apiFetch = async (url, options) => {
  const response = await fetch(url, options);
  if (response.status === 401) {
    window.dispatchEvent(new Event('login-required'));
  }
  return response;
};
