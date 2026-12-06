/// <reference types="vite/client" />
import axios from 'axios';
import { API_URL } from '../utils/constants';

const api = axios.create({
  baseURL: API_URL,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('access_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  // The session picked in the Academic Session switcher. Sending it on every
  // request keeps lists, dashboards and reports on the same session even when
  // a screen forgets to pass ?academic_year=.
  const yearId = localStorage.getItem('active_academic_year');
  if (yearId) {
    config.headers['X-Academic-Year'] = yearId;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;
      const refreshToken = localStorage.getItem('refresh_token');
      if (refreshToken) {
        try {
          const res = await axios.post(`${API_URL}/auth/token/refresh/`, { refresh: refreshToken });
          localStorage.setItem('access_token', res.data.access);
          originalRequest.headers.Authorization = `Bearer ${res.data.access}`;
          return api(originalRequest);
        } catch {
          localStorage.removeItem('access_token');
          localStorage.removeItem('refresh_token');
          // Already on the login page: a redirect would reload it in a loop
          // (and hide the "invalid credentials" message).
          if (window.location.pathname !== '/login') window.location.href = '/login';
        }
      } else {
        if (window.location.pathname !== '/login') window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

export default api;
