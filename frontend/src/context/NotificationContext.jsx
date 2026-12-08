
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import {
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Info,
  X,
} from "lucide-react";

const NotificationContext = createContext(null);

const CONFIG = {
  success: {
    icon: CheckCircle2,
    styles: "border-emerald-200 bg-emerald-50 text-emerald-800",
  },
  error: {
    icon: XCircle,
    styles: "border-rose-200 bg-rose-50 text-rose-800",
  },
  warning: {
    icon: AlertTriangle,
    styles: "border-amber-200 bg-amber-50 text-amber-800",
  },
  info: {
    icon: Info,
    styles: "border-blue-200 bg-blue-50 text-blue-800",
  },
};

export function NotificationProvider({ children }) {
  const [notifications, setNotifications] = useState([]);

  const notify = useCallback((message, type = "info") => {
    const id = `${Date.now()}-${Math.random()}`;

    setNotifications((current) => [
      ...current,
      {
        id,
        message,
        type: CONFIG[type] ? type : "info",
      },
    ]);

    return id;
  }, []);

  const dismiss = useCallback((id) => {
    setNotifications((current) =>
      current.filter((item) => item.id !== id)
    );
  }, []);

  useEffect(() => {
    const timers = notifications.map((item) =>
      setTimeout(() => dismiss(item.id), 4000)
    );

    return () => timers.forEach(clearTimeout);
  }, [notifications, dismiss]);

  return (
    <NotificationContext.Provider value={{ notify }}>
      {children}

      <div
        className="fixed right-4 top-4 z-[9999] flex w-[calc(100%-2rem)] max-w-sm flex-col gap-3"
        aria-live="polite"
        aria-atomic="false"
      >
        {notifications.map((item) => {
          const Icon = CONFIG[item.type].icon;

          return (
            <div
              key={item.id}
              role="alert"
              className={`flex items-start gap-3 rounded-xl border p-4 shadow-lg ${CONFIG[item.type].styles}`}
            >
              <Icon size={21} className="mt-0.5 shrink-0" />

              <p className="flex-1 text-sm font-medium">
                {item.message}
              </p>

              <button
                type="button"
                onClick={() => dismiss(item.id)}
                className="shrink-0 opacity-70 transition hover:opacity-100"
                aria-label="Cerrar notificación"
              >
                <X size={18} />
              </button>
            </div>
          );
        })}
      </div>
    </NotificationContext.Provider>
  );
}

export function useNotification() {
  const context = useContext(NotificationContext);

  if (!context) {
    throw new Error(
      "useNotification debe utilizarse dentro de NotificationProvider"
    );
  }

  return context;
}
