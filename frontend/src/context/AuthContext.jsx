// src/context/AuthContext.jsx
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import api, { clearAuthStorage, getStoredToken } from "../services/api";

export const AuthContext = createContext();

function parseJwtPayload(token) {
  try {
    const parts = String(token || "").split(".");
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=");
    const json = decodeURIComponent(
      atob(padded)
        .split("")
        .map((c) => `%${`00${c.charCodeAt(0).toString(16)}`.slice(-2)}`)
        .join("")
    );
    return JSON.parse(json);
  } catch {
    return null;
  }
}

function getTokenExpirationMs(token) {
  const payload = parseJwtPayload(token);
  if (!payload || typeof payload.exp !== "number") return null;
  return payload.exp * 1000;
}

function isTokenExpired(token) {
  const expMs = getTokenExpirationMs(token);
  if (!expMs) return true;
  return Date.now() >= expMs;
}

function readStoredUser() {
  const token = getStoredToken();
  if (!token || isTokenExpired(token)) {
    clearAuthStorage();
    return null;
  }

  try {
    const saved = localStorage.getItem("user") || sessionStorage.getItem("user");
    return saved ? JSON.parse(saved) : null;
  } catch {
    clearAuthStorage();
    return null;
  }
}

function saveSession(userData, rememberMe = true) {
  clearAuthStorage();
  const storage = rememberMe ? localStorage : sessionStorage;
  storage.setItem("token", userData.access_token);
  storage.setItem("user", JSON.stringify(userData));
}

function updateStoredUser(nextUser) {
  if (localStorage.getItem("token")) {
    localStorage.setItem("user", JSON.stringify(nextUser));
  } else if (sessionStorage.getItem("token")) {
    sessionStorage.setItem("user", JSON.stringify(nextUser));
  }
}

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(readStoredUser);
  const [loading, setLoading] = useState(() => Boolean(getStoredToken()));

  const clearSession = useCallback(() => {
    clearAuthStorage();
    setUser(null);
  }, []);

  const login = async (email, password, rememberMe = true) => {
    setLoading(true);
    try {
      const res = await api.post("/auth/login", {
        email,
        password,
        remember_me: rememberMe,
      });

      const userData = res.data;
      saveSession(userData, rememberMe);
      setUser(userData);
      return userData;
    } finally {
      setLoading(false);
    }
  };

  const logout = useCallback(async () => {
    const token = getStoredToken();
    if (token && !isTokenExpired(token)) {
      try {
        await api.post("/auth/logout");
      } catch {
        // Si el token ya venció o falló red, igual limpiamos sesión local
      }
    }
    clearSession();
  }, [clearSession]);

  const hasRole = (...roles) => {
    if (!user?.rol) {
      return false;
    }

    return roles
      .map((role) => role.toUpperCase())
      .includes(String(user.rol).toUpperCase());
  };

  // Validar vigencia de sesión contra el backend al iniciar/recargar
  useEffect(() => {
    let active = true;

    const verifySession = async () => {
      const token = getStoredToken();
      if (!token || isTokenExpired(token)) {
        clearSession();
        if (active) setLoading(false);
        return;
      }

      try {
        const res = await api.get("/auth/me");
        if (!active) return;
        const me = res.data;
        setUser((prev) => {
          const merged = {
            ...(prev || {}),
            user_id: me.id,
            nombre: me.nombre,
            email: me.email,
            rol: me.rol?.nombre || prev?.rol,
            empresa_id: me.empresa_id,
            permisos: me.permisos,
          };
          updateStoredUser(merged);
          return merged;
        });
      } catch {
        if (active) clearSession();
      } finally {
        if (active) setLoading(false);
      }
    };

    verifySession();
    return () => {
      active = false;
    };
  }, [clearSession]);

  // Cierre automático cuando expira el JWT o al volver a enfocar la pestaña
  useEffect(() => {
    const token = getStoredToken();
    if (!token || !user) return undefined;

    const expMs = getTokenExpirationMs(token);
    if (!expMs) {
      clearSession();
      return undefined;
    }

    const checkExpiry = () => {
      const currentToken = getStoredToken();
      if (!currentToken || isTokenExpired(currentToken)) {
        clearSession();
        if (window.location.pathname !== "/login") {
          window.location.href = "/login?expired=1";
        }
      }
    };

    const remainingMs = expMs - Date.now();
    if (remainingMs <= 0) {
      checkExpiry();
      return undefined;
    }

    const MAX_TIMEOUT_MS = 2147483647;
    const timeoutId = setTimeout(checkExpiry, Math.min(remainingMs, MAX_TIMEOUT_MS));

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        checkExpiry();
      }
    };
    const handleAuthExpired = () => clearSession();

    window.addEventListener("focus", checkExpiry);
    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("auth:expired", handleAuthExpired);

    return () => {
      clearTimeout(timeoutId);
      window.removeEventListener("focus", checkExpiry);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("auth:expired", handleAuthExpired);
    };
  }, [user, clearSession]);

  const isAuthenticated = Boolean(user && getStoredToken() && !isTokenExpired(getStoredToken()));

  return (
    <AuthContext.Provider
      value={{
        user,
        setUser,
        login,
        logout,
        loading,
        hasRole,
        isAuthenticated,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

// Hook para acceder fácilmente al contexto de autenticación
export const useAuth = () => {
  return useContext(AuthContext);
};
