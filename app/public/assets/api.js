(function () {
  async function parseResponseBody(response) {
    const text = await response.text();
    if (!text) {
      return null;
    }

    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('json')) {
      try {
        return JSON.parse(text);
      } catch (error) {
        if (!response.ok) {
          return { error: { message: text } };
        }
        throw error;
      }
    }

    try {
      return JSON.parse(text);
    } catch (error) {
      return response.ok ? text : { error: { message: text } };
    }
  }

  async function api(path, options = {}) {
    const response = await fetch(path, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {})
      }
    });

    if (response.status === 401) {
      window.location.href = '/login.html';
      return null;
    }

    if (response.status === 403) {
      alert('You do not have access to this page.');
      window.location.href = '/login.html';
      return null;
    }

    const data = await parseResponseBody(response);
    if (!response.ok) {
      throw new Error(data?.error?.message || data?.message || 'Request failed');
    }
    return data;
  }

  async function logout() {
    try {
      await api('/api/auth/logout', { method: 'POST' });
    } catch (error) {
      console.error('Logout request failed:', error);
    } finally {
      window.location.href = '/login.html';
    }
  }

  async function loadCurrentUser() {
    const data = await api('/api/auth/me');
    if (data?.user) {
      window.currentUser = data.user;
    }
  }

  window.LUApi = { api, logout, loadCurrentUser };
}());
