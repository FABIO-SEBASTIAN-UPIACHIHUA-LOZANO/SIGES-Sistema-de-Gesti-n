// src/components/Navbar.jsx
import React, { useCallback, useContext, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Menu,
  Search,
  Bell,
  ChevronDown,
  LogOut,
  CheckCheck,
  Clock,
  XCircle,
  Wrench,
  ArrowRight,
} from "lucide-react";

import { AuthContext } from "../context/AuthContext";
import api from "../services/api";

function formatShortTime(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("es-PE", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function Navbar({ onMenuClick }) {
  const { user, logout } = useContext(AuthContext);
  const navigate = useNavigate();

  const [unreadCount, setUnreadCount] = useState(0);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [recentNotifications, setRecentNotifications] = useState([]);
  const [loadingNotifs, setLoadingNotifs] = useState(false);
  const dropdownRef = useRef(null);

  const roleName = String(user?.rol || "USUARIO").toUpperCase();
  const displayName = user?.nombre || "Usuario";
  const initials = displayName.slice(0, 2).toUpperCase();

  const fetchUnreadCount = useCallback(async () => {
    try {
      const res = await api.get("/notifications/unread-count");
      setUnreadCount(Number(res.data?.unread_count || 0));
    } catch {
      // Silenciar errores puntuales de polling
    }
  }, []);

  const fetchRecentNotifications = useCallback(async () => {
    try {
      setLoadingNotifs(true);
      const res = await api.get("/notifications/", { params: { limit: 6 } });
      setRecentNotifications(Array.isArray(res.data) ? res.data : []);
    } catch {
      setRecentNotifications([]);
    } finally {
      setLoadingNotifs(false);
    }
  }, []);

  useEffect(() => {
    fetchUnreadCount();
    const interval = setInterval(fetchUnreadCount, 60000);
    const onUpdated = () => fetchUnreadCount();
    window.addEventListener("notifications:updated", onUpdated);
    return () => {
      clearInterval(interval);
      window.removeEventListener("notifications:updated", onUpdated);
    };
  }, [fetchUnreadCount]);

  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  const toggleDropdown = () => {
    const nextOpen = !dropdownOpen;
    setDropdownOpen(nextOpen);
    if (nextOpen) {
      fetchRecentNotifications();
      fetchUnreadCount();
    }
  };

  const handleNotificationClick = async (notif) => {
    if (!notif.leido) {
      try {
        await api.patch(`/notifications/${notif.id}/read`);
        setRecentNotifications((prev) =>
          prev.map((item) => (item.id === notif.id ? { ...item, leido: true } : item))
        );
        setUnreadCount((prev) => Math.max(0, prev - 1));
      } catch {
        // Continuar con la navegación
      }
    }

    setDropdownOpen(false);
    if (notif.licencia_id || notif.tipo?.startsWith("LICENCIA_")) {
      navigate("/licencias");
    } else if (notif.servicio_id) {
      navigate(`/servicios/${notif.servicio_id}`);
    } else {
      navigate("/notificaciones");
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await api.patch("/notifications/read-all");
      setRecentNotifications((prev) => prev.map((item) => ({ ...item, leido: true })));
      setUnreadCount(0);
      window.dispatchEvent(new CustomEvent("notifications:updated"));
    } catch {
      // Sin acción adicional
    }
  };

  const renderNotifIcon = (tipo) => {
    if (tipo === "LICENCIA_VENCIDA") return <XCircle className="h-4 w-4 text-rose-600" />;
    if (tipo === "LICENCIA_POR_VENCER") return <Clock className="h-4 w-4 text-amber-600" />;
    if (tipo === "SERVICIO") return <Wrench className="h-4 w-4 text-indigo-600" />;
    return <Bell className="h-4 w-4 text-emerald-600" />;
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

            <span className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] text-slate-400">
              ⌘ K
            </span>
          </div>
        </div>

        {/* Right */}
        <div className="flex items-center gap-2">
          <div className="relative" ref={dropdownRef}>
            <button
              type="button"
              onClick={toggleDropdown}
              title="Notificaciones y alertas"
              className="relative rounded-xl p-2.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-700"
            >
              <Bell className="h-5 w-5" />
              {unreadCount > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-[20px] items-center justify-center rounded-full border-2 border-white bg-red-500 px-1 text-[10px] font-bold text-white">
                  {unreadCount > 99 ? "99+" : unreadCount}
                </span>
              )}
            </button>

            {dropdownOpen && (
              <div className="absolute right-0 mt-2 w-80 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl sm:w-96">
                <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                  <div>
                    <p className="text-sm font-bold text-slate-900">Notificaciones</p>
                    <p className="text-xs text-slate-500">
                      {unreadCount > 0
                        ? `${unreadCount} sin leer`
                        : "Estás al día"}
                    </p>
                  </div>

                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={handleMarkAllRead}
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-indigo-600 hover:bg-indigo-50"
                    >
                      <CheckCheck className="h-3.5 w-3.5" />
                      Marcar todas
                    </button>
                  )}
                </div>

                <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
                  {loadingNotifs ? (
                    <div className="py-8 text-center text-xs text-slate-400">
                      Cargando notificaciones...
                    </div>
                  ) : recentNotifications.length === 0 ? (
                    <div className="py-8 text-center text-xs text-slate-400">
                      No tienes notificaciones recientes.
                    </div>
                  ) : (
                    recentNotifications.map((notif) => (
                      <button
                        key={notif.id}
                        type="button"
                        onClick={() => handleNotificationClick(notif)}
                        className={`flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-slate-50 ${
                          notif.leido ? "bg-white" : "bg-indigo-50/40"
                        }`}
                      >
                        <div className="mt-0.5 shrink-0 rounded-lg bg-slate-100 p-1.5">
                          {renderNotifIcon(notif.tipo)}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="truncate text-xs font-semibold text-slate-800">
                              {notif.titulo || "Notificación"}
                            </p>
                            {!notif.leido && (
                              <span className="h-2 w-2 shrink-0 rounded-full bg-indigo-600" />
                            )}
                          </div>
                          <p className="mt-0.5 line-clamp-2 text-xs text-slate-600">
                            {notif.mensaje}
                          </p>
                          <p className="mt-1 text-[10px] text-slate-400">
                            {formatShortTime(notif.fecha)}
                          </p>
                        </div>
                      </button>
                    ))
                  )}
                </div>

                {roleName !== "SUPERADMIN" && (
                  <div className="border-t border-slate-100 bg-slate-50 p-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setDropdownOpen(false);
                        navigate("/notificaciones");
                      }}
                      className="flex w-full items-center justify-center gap-1.5 rounded-xl py-1.5 text-xs font-semibold text-indigo-600 transition hover:bg-indigo-50"
                    >
                      Ver centro de notificaciones
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="mx-1 hidden h-8 w-px bg-slate-200 sm:block" />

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
