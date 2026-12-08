
import React, { useContext, useEffect, useState } from "react";
import {
  Menu,
  Search,
  Bell,
  ChevronDown,
  LogOut,
  Check,
  CheckCheck,
  X,
  Clock,
} from "lucide-react";

import { AuthContext } from "../context/AuthContext";
import api from "../services/api";

export function Navbar({ onMenuClick }) {
  const { user, logout } = useContext(AuthContext);

  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [showNotifications, setShowNotifications] = useState(false);

  const roleName = String(user?.rol || "USUARIO").toUpperCase();
  const displayName = user?.nombre || "Usuario";
  const initials = displayName.slice(0, 2).toUpperCase();

  const loadNotifications = async () => {
    try {
      const [notificationsResponse, countResponse] = await Promise.all([
        api.get("/notifications/mine"),
        api.get("/notifications/unread-count"),
      ]);

      setNotifications(notificationsResponse.data);
      setUnreadCount(countResponse.data.count);
    } catch (error) {
      console.error("Error al cargar notificaciones:", error);
    }
  };

  useEffect(() => {
    if (!user) return;

    loadNotifications();

    const interval = setInterval(loadNotifications, 30000);

    return () => clearInterval(interval);
  }, [user?.id]);

  const markAsRead = async (notificationId) => {
    try {
      await api.patch(`/notifications/${notificationId}/read`);
      await loadNotifications();
    } catch (error) {
      console.error("Error al marcar notificación:", error);
    }
  };

  const markAllAsRead = async () => {
    try {
      await api.patch("/notifications/mine/read-all");
      await loadNotifications();
    } catch (error) {
      console.error("Error al marcar todas las notificaciones:", error);
    }
  };

  const formatDate = (date) => {
    return new Date(date).toLocaleString("es-PE", {
      dateStyle: "short",
      timeStyle: "short",
    });
  };

  const typeColor = (type) => {
    switch (String(type).toUpperCase()) {
      case "SUCCESS":
        return "bg-green-100 text-green-700";
      case "ERROR":
        return "bg-red-100 text-red-700";
      case "WARNING":
        return "bg-amber-100 text-amber-700";
      default:
        return "bg-blue-100 text-blue-700";
    }
  };

  return (
    <header className="sticky top-0 z-30 flex h-[72px] items-center border-b border-slate-200 bg-white/90 px-4 backdrop-blur-xl sm:px-6">
      <div className="flex w-full items-center justify-between gap-4">

        {/* Left */}
        <div className="flex items-center gap-3">
          <button
            onClick={onMenuClick}
            className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 lg:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>

          <div className="relative hidden md:block">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />

            <input
              placeholder="Buscar..."
              className="h-10 w-[280px] rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-4 text-sm outline-none transition focus:border-indigo-400 focus:bg-white focus:ring-4 focus:ring-indigo-500/10"
            />
          </div>
        </div>

        {/* Right */}
        <div className="flex items-center gap-2">

          {/* Notifications */}
          <div className="relative">
            <button
              onClick={() => {
                setShowNotifications(!showNotifications);
                if (!showNotifications) loadNotifications();
              }}
              title="Notificaciones"
              className="relative rounded-xl p-2.5 text-slate-500 hover:bg-slate-100"
            >
              <Bell className="h-5 w-5" />

              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-white bg-red-500 px-1 text-[10px] font-bold text-white">
                  {unreadCount > 99 ? "99+" : unreadCount}
                </span>
              )}
            </button>

            {showNotifications && (
              <div className="absolute right-0 top-14 z-50 w-[340px] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl sm:w-[390px]">

                <div className="flex items-center justify-between border-b border-slate-100 p-4">
                  <div>
                    <h3 className="font-semibold text-slate-800">
                      Notificaciones
                    </h3>
                    <p className="text-xs text-slate-500">
                      {unreadCount} sin leer
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    {unreadCount > 0 && (
                      <button
                        onClick={markAllAsRead}
                        title="Marcar todas como leídas"
                        className="rounded-lg p-2 text-indigo-600 hover:bg-indigo-50"
                      >
                        <CheckCheck className="h-4 w-4" />
                      </button>
                    )}

                    <button
                      onClick={() => setShowNotifications(false)}
                      className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="max-h-[400px] overflow-y-auto">
                  {notifications.length === 0 ? (
                    <div className="px-4 py-10 text-center">
                      <Bell className="mx-auto mb-2 h-8 w-8 text-slate-300" />
                      <p className="text-sm text-slate-500">
                        No tienes notificaciones.
                      </p>
                    </div>
                  ) : (
                    notifications.map((notification) => (
                      <div
                        key={notification.id}
                        className={`border-b border-slate-100 p-4 ${
                          notification.leida ? "bg-white" : "bg-indigo-50/50"
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <span
                            className={`mt-1 rounded-lg p-2 ${typeColor(notification.tipo)}`}
                          >
                            <Bell className="h-4 w-4" />
                          </span>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-sm font-semibold text-slate-800">
                                {notification.titulo}
                              </p>

                              {!notification.leida && (
                                <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-indigo-600" />
                              )}
                            </div>

                            <p className="mt-1 break-words text-sm text-slate-600">
                              {notification.mensaje}
                            </p>

                            <div className="mt-2 flex items-center justify-between">
                              <span className="flex items-center gap-1 text-xs text-slate-400">
                                <Clock className="h-3 w-3" />
                                {formatDate(notification.fecha)}
                              </span>

                              {!notification.leida && (
                                <button
                                  onClick={() => markAsRead(notification.id)}
                                  className="flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-800"
                                >
                                  <Check className="h-3 w-3" />
                                  Marcar leída
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="mx-1 hidden h-8 w-px bg-slate-200 sm:block" />

          {/* User */}
          <button className="flex items-center gap-3 rounded-xl p-1.5 pr-2 hover:bg-slate-50">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-100 text-sm font-bold text-indigo-700">
              {initials}
            </div>

            <div className="hidden text-left sm:block">
              <p className="max-w-[130px] truncate text-sm font-semibold text-slate-800">
                {displayName}
              </p>

              <p className="text-xs font-semibold uppercase text-indigo-600">
                {roleName}
              </p>
            </div>

            <ChevronDown className="hidden h-4 w-4 text-slate-400 sm:block" />
          </button>

          <button
            onClick={logout}
            title="Cerrar sesión"
            className="rounded-xl p-2.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
          >
            <LogOut className="h-5 w-5" />
          </button>
        </div>
      </div>
    </header>
  );
}
