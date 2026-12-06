import axios from 'axios';

const API_BASE_URL = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

// Keep JWT strictly in memory (never localStorage/sessionStorage)
let inMemoryToken = null;

export function setAuthToken(token) {
  inMemoryToken = token || null;
}

export function getAuthToken() {
  return inMemoryToken;
}

export function getApiBaseUrl() {
  return API_BASE_URL;
}

export function resolveAssetUrl(url) {
  if (!url) return '';
  if (url.startsWith('https://') || url.startsWith('http://')) {
    return url;
  }
  if (url.startsWith('/')) {
    return `${API_BASE_URL}${url}`;
  }
  return '';
}

export const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  timeout: 15000,
});

api.interceptors.request.use((config) => {
  if (inMemoryToken) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${inMemoryToken}`;
  }
  return config;
});

export function getErrorMessage(error, fallback = 'Request failed. Please try again.') {
  return (
    error?.response?.data?.message ||
    error?.message ||
    fallback
  );
}

export default api;
