import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:8000/api",
});

export function getStoredToken() {
  return localStorage.getItem("token") || sessionStorage.getItem("token");
}

export function clearAuthStorage() {
  localStorage.removeItem("token");
  localStorage.removeItem("user");
  sessionStorage.removeItem("token");
  sessionStorage.removeItem("user");
}

api.interceptors.request.use((config) => {
  const token = getStoredToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const detail = String(error.response?.data?.detail || "").toLowerCase();
    const requestUrl = String(error.config?.url || "");
    const isLoginRequest = requestUrl.includes("/auth/login");

    const isInvalidSessionError =
      status === 401 ||
      (status === 400 && detail.includes("usuario inactivo")) ||
      (status === 403 && detail.includes("empresa") && detail.includes("inactiva o suspendida"));

    if (!isLoginRequest && isInvalidSessionError) {
      clearAuthStorage();
      window.dispatchEvent(new CustomEvent("auth:expired"));

      const currentPath = window.location.pathname;
      if (currentPath !== "/login" && !currentPath.startsWith("/captura-movil/")) {
        window.location.href = "/login?expired=1";
      }
    }

    return Promise.reject(error);
  }
);

export default api;