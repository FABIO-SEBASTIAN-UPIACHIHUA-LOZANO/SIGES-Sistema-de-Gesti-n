import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  Bell,
  Check,
  CheckCheck,
  Clock,
  KeyRound,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Send,
  Trash2,
  Wrench,
  X,
  XCircle,
} from "lucide-react";
import api from "../services/api";

const TYPE_BADGES = {
  LICENCIA_VENCIDA: {
    label: "Licencia vencida",
    className: "bg-rose-50 text-rose-700 border-rose-200",
    icon: XCircle,
  },
  LICENCIA_POR_VENCER: {
    label: "Licencia por vencer",
    className: "bg-amber-50 text-amber-700 border-amber-200",
    icon: Clock,
  },
  SERVICIO: {
    label: "Servicio",
    className: "bg-indigo-50 text-indigo-700 border-indigo-200",
    icon: Wrench,
  },
  INTERNA: {
    label: "Notificación",
    className: "bg-emerald-50 text-emerald-700 border-emerald-200",
    icon: Bell,
  },
};

function formatDateTime(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("es-PE", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function notifyBellRefresh() {
  window.dispatchEvent(new CustomEvent("notifications:updated"));
}

export function Notifications() {
  const navigate = useNavigate();

  const [notifications, setNotifications] = useState([]);
  const [licenseAlerts, setLicenseAlerts] = useState(null);
  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState("TODAS");
  const [search, setSearch] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [markingAll, setMarkingAll] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [formError, setFormError] = useState("");
  const [form, setForm] = useState({
    servicio_id: "",
    titulo: "",
    mensaje: "",
  });

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const [notifRes, alertsRes] = await Promise.all([
        api.get("/notifications/"),
        api.get("/licenses/alerts").catch(() => ({ data: null })),
      ]);
      setNotifications(Array.isArray(notifRes.data) ? notifRes.data : []);
      setLicenseAlerts(alertsRes.data || null);
      notifyBellRefresh();
    } catch (err) {
      console.error("Error al cargar notificaciones:", err);
      setError(err.response?.data?.detail || "No se pudieron cargar las notificaciones.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const openSendModal = async () => {
    setFormError("");
    setForm({ servicio_id: "", titulo: "", mensaje: "" });
    setModalOpen(true);
    if (services.length === 0) {
      try {
        const res = await api.get("/services/");
        setServices(Array.isArray(res.data) ? res.data : []);
      } catch {
        setServices([]);
      }
    }
  };

  const handleMarkAsRead = async (id) => {
    try {
      setBusyId(id);
      const res = await api.patch(`/notifications/${id}/read`);
      setNotifications((prev) => prev.map((item) => (item.id === id ? res.data : item)));
      notifyBellRefresh();
    } catch (err) {
      setError(err.response?.data?.detail || "No se pudo marcar la notificación como leída.");
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkAllAsRead = async () => {
    try {
      setMarkingAll(true);
      await api.patch("/notifications/read-all");
      const nowIso = new Date().toISOString();
      setNotifications((prev) =>
        prev.map((item) => (item.leido ? item : { ...item, leido: true, leido_en: nowIso }))
      );
      notifyBellRefresh();
    } catch (err) {
      setError(err.response?.data?.detail || "No se pudieron marcar todas como leídas.");
    } finally {
      setMarkingAll(false);
    }
  };

  const handleDelete = async (id) => {
    try {
      setBusyId(id);
      await api.delete(`/notifications/${id}`);
      setNotifications((prev) => prev.filter((item) => item.id !== id));
      notifyBellRefresh();
    } catch (err) {
      setError(err.response?.data?.detail || "No se pudo eliminar la notificación.");
    } finally {
      setBusyId(null);
    }
  };

  const handleSendSubmit = async (e) => {
    e.preventDefault();
    setFormError("");
    if (!form.mensaje.trim()) {
      setFormError("Escribe el mensaje de la notificación.");
      return;
    }

    try {
      setSending(true);
      const payload = {
        servicio_id: form.servicio_id ? Number(form.servicio_id) : null,
        titulo: form.titulo.trim() || null,
        tipo: form.servicio_id ? "SERVICIO" : "INTERNA",
        mensaje: form.mensaje.trim(),
      };
      const res = await api.post("/notifications/send", payload);
      setNotifications((prev) => [res.data, ...prev]);
      setModalOpen(false);
      notifyBellRefresh();
    } catch (err) {
      setFormError(err.response?.data?.detail || "No se pudo enviar la notificación.");
    } finally {
      setSending(false);
    }
  };

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.leido).length,
    [notifications]
  );

  const licenseNotifCount = useMemo(
    () =>
      notifications.filter(
        (n) => n.tipo === "LICENCIA_VENCIDA" || n.tipo === "LICENCIA_POR_VENCER"
      ).length,
    [notifications]
  );

  const serviceNotifCount = useMemo(
    () => notifications.filter((n) => n.tipo === "SERVICIO" || n.tipo === "INTERNA").length,
    [notifications]
  );

  const filteredNotifications = useMemo(() => {
    const q = search.trim().toLowerCase();
    return notifications.filter((n) => {
      if (activeTab === "NO_LEIDAS" && n.leido) return false;
      if (
        activeTab === "LICENCIAS" &&
        n.tipo !== "LICENCIA_VENCIDA" &&
        n.tipo !== "LICENCIA_POR_VENCER"
      ) {
        return false;
      }
      if (activeTab === "SERVICIOS" && n.tipo !== "SERVICIO" && n.tipo !== "INTERNA") {
        return false;
      }
      if (!q) return true;
      return (
        (n.titulo && n.titulo.toLowerCase().includes(q)) ||
        n.mensaje.toLowerCase().includes(q) ||
        (n.cliente_nombre && n.cliente_nombre.toLowerCase().includes(q)) ||
        (n.licencia_nombre && n.licencia_nombre.toLowerCase().includes(q))
      );
    });
  }, [notifications, activeTab, search]);

  return (
    <div className="space-y-6">
      {/* Encabezado */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-slate-900">
            <Bell className="h-7 w-7 text-indigo-600" />
            Centro de Notificaciones y Alertas
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Administra avisos de servicios, comunicaciones a clientes y alertas automáticas de licencias.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={fetchData}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Actualizar
          </button>

          {unreadCount > 0 && (
            <button
              onClick={handleMarkAllAsRead}
              disabled={markingAll}
              className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2.5 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-100 disabled:opacity-50"
            >
              <CheckCheck className="h-4 w-4" />
              Marcar todas leídas
            </button>
          )}

          <button
            onClick={openSendModal}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/25 transition hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            Nueva Notificación
          </button>
        </div>
      </div>

      {/* Tarjetas de resumen */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <Bell className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Total Notificaciones</p>
              <p className="text-2xl font-bold text-slate-900">{notifications.length}</p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Sin Leer</p>
              <p className="text-2xl font-bold text-rose-700">{unreadCount}</p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Alertas de Licencias</p>
              <p className="text-2xl font-bold text-amber-700">
                {licenseAlerts ? licenseAlerts.total_alertas : licenseNotifCount}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <Wrench className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Avisos de Servicios</p>
              <p className="text-2xl font-bold text-slate-900">{serviceNotifCount}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Resumen de vencimientos de licencias */}
      {licenseAlerts && licenseAlerts.total_alertas > 0 && (
        <div className="flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50/80 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3 text-amber-900">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div className="text-sm">
              <p className="font-semibold">
                Alertas activas de vencimiento de licencias ({licenseAlerts.total_alertas})
              </p>
              <p className="mt-0.5 text-amber-800">
                {licenseAlerts.vencidas > 0 && (
                  <span className="font-semibold">{licenseAlerts.vencidas} vencidas</span>
                )}
                {licenseAlerts.vencidas > 0 && licenseAlerts.por_vencer > 0 && " y "}
                {licenseAlerts.por_vencer > 0 && (
                  <span className="font-semibold">
                    {licenseAlerts.por_vencer} próximas a vencer (≤{licenseAlerts.dias_anticipacion} días)
                  </span>
                )}
                .
              </p>
            </div>
          </div>

          <button
            onClick={() => navigate("/licencias")}
            className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-amber-300 bg-white px-3.5 py-2 text-xs font-semibold text-amber-800 transition hover:bg-amber-100"
          >
            <KeyRound className="h-3.5 w-3.5" />
            Ir a Licencias
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Filtros */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-slate-50 p-1">
          {[
            { id: "TODAS", label: "Todas" },
            { id: "NO_LEIDAS", label: `Sin leer (${unreadCount})` },
            { id: "LICENCIAS", label: "Licencias" },
            { id: "SERVICIOS", label: "Servicios" },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                activeTab === tab.id
                  ? "bg-white text-indigo-600 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-80">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Buscar por título, mensaje, cliente o licencia..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-10 pr-4 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>
      </div>

      {/* Lista de notificaciones */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
        {loading ? (
          <div className="flex items-center justify-center gap-3 py-16 text-sm text-slate-500">
            <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
            Cargando notificaciones...
          </div>
        ) : filteredNotifications.length === 0 ? (
          <div className="py-16 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
              <Bell className="h-6 w-6" />
            </div>
            <p className="mt-3 text-sm font-semibold text-slate-800">
              No hay notificaciones en esta vista
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Las alertas de servicios y vencimientos de licencias aparecerán aquí automáticamente.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredNotifications.map((notif) => {
              const badge = TYPE_BADGES[notif.tipo] || TYPE_BADGES.INTERNA;
              const BadgeIcon = badge.icon;
              const isBusy = busyId === notif.id;

              return (
                <div
                  key={notif.id}
                  className={`flex flex-col gap-4 p-5 transition sm:flex-row sm:items-start sm:justify-between ${
                    notif.leido ? "bg-white" : "bg-indigo-50/35"
                  }`}
                >
                  <div className="flex items-start gap-3.5">
                    <div
                      className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${badge.className}`}
                    >
                      <BadgeIcon className="h-5 w-5" />
                    </div>

                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {!notif.leido && (
                          <span className="h-2 w-2 rounded-full bg-indigo-600" title="No leída" />
                        )}
                        <span
                          className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                        <h3 className="text-sm font-semibold text-slate-900">
                          {notif.titulo || "Notificación"}
                        </h3>
                      </div>

                      <p className="text-sm text-slate-600">{notif.mensaje}</p>

                      <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-slate-400">
                        <span>{formatDateTime(notif.fecha)}</span>
                        {notif.cliente_nombre && (
                          <span className="font-medium text-slate-500">
                            Cliente: {notif.cliente_nombre}
                          </span>
                        )}
                        {notif.servicio_id && (
                          <button
                            onClick={() => navigate(`/servicios/${notif.servicio_id}`)}
                            className="font-semibold text-indigo-600 hover:underline"
                          >
                            Ver servicio #{notif.servicio_id}
                          </button>
                        )}
                        {notif.licencia_id && (
                          <button
                            onClick={() => navigate("/licencias")}
                            className="font-semibold text-amber-700 hover:underline"
                          >
                            Ver en Licencias
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2 self-end sm:self-center">
                    {!notif.leido && (
                      <button
                        onClick={() => handleMarkAsRead(notif.id)}
                        disabled={isBusy}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-50 disabled:opacity-50"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Marcar leída
                      </button>
                    )}

                    <button
                      onClick={() => handleDelete(notif.id)}
                      disabled={isBusy}
                      title="Eliminar notificación"
                      className="rounded-lg p-2 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal Enviar Notificación */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
                <Send className="h-5 w-5 text-indigo-600" />
                Enviar Notificación
              </h2>
              <button
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {formError && (
              <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
                {formError}
              </div>
            )}

            <form onSubmit={handleSendSubmit} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Servicio asociado (Opcional)
                </label>
                <select
                  value={form.servicio_id}
                  onChange={(e) => setForm((prev) => ({ ...prev, servicio_id: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500"
                >
                  <option value="">Notificación interna general</option>
                  {services.map((srv) => (
                    <option key={srv.id} value={srv.id}>
                      Servicio #{srv.id} — {srv.tipo_servicio} ({srv.estado})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Título (Opcional)
                </label>
                <input
                  type="text"
                  value={form.titulo}
                  onChange={(e) => setForm((prev) => ({ ...prev, titulo: e.target.value }))}
                  placeholder="Ej. Equipo listo para recojo"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Mensaje *
                </label>
                <textarea
                  rows="3"
                  required
                  value={form.mensaje}
                  onChange={(e) => setForm((prev) => ({ ...prev, mensaje: e.target.value }))}
                  placeholder="Escribe el detalle del aviso o recordatorio..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                />
              </div>

              <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={sending}
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white shadow-md hover:bg-indigo-700 disabled:opacity-50"
                >
                  <Send className="h-4 w-4" />
                  {sending ? "Enviando..." : "Registrar notificación"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
