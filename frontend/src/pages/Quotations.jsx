
import React, { useEffect, useMemo, useState } from "react";
import {
  FileText,
  Search,
  RefreshCw,
  Plus,
  Eye,
  Download,
  X,
  Trash2,
  User,
  CalendarDays,
  Package,
  Wrench,
  CircleDollarSign,
  AlertCircle,
  Loader2,
  ClipboardList,
} from "lucide-react";

import api from "../services/api";
import { useAuth } from "../context/AuthContext";
import { hasModulePermission } from "../utils/permissions";

const formatMoney = (value) =>
  new Intl.NumberFormat("es-PE", {
    style: "currency",
    currency: "PEN",
  }).format(Number(value || 0));

const formatDate = (value) => {
  if (!value) return "—";

  return new Date(value).toLocaleString("es-PE", {
    dateStyle: "medium",
    timeStyle: "short",
  });
};

const getError = (error) =>
  error.response?.data?.detail ||
  error.message ||
  "Ocurrió un error inesperado.";

const emptyItem = () => ({
  producto_id: "",
  concepto: "",
  cantidad: "1",
  precio_unitario: "0",
});

export const Quotations = () => {
  const { user } = useAuth();

  const canCreate = hasModulePermission(
    user,
    "cotizaciones",
    "crear"
  );

  const canViewServices = hasModulePermission(
    user,
    "servicios",
    "ver"
  );

  const [quotations, setQuotations] = useState([]);
  const [clients, setClients] = useState([]);
  const [products, setProducts] = useState([]);
  const [services, setServices] = useState([]);

  const [loading, setLoading] = useState(true);
  const [loadingServices, setLoadingServices] = useState(false);
  const [saving, setSaving] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [error, setError] = useState("");
  const [search, setSearch] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [selectedQuotation, setSelectedQuotation] = useState(null);

  const [form, setForm] = useState({
    cliente_id: "",
    servicio_id: "",
    descripcion: "",
    observaciones: "",
    items: [emptyItem()],
  });

  const loadData = async () => {
    setLoading(true);
    setError("");

    try {
      const [quotationsRes, clientsRes, productsRes] =
        await Promise.all([
          api.get("/quotations/"),
          api.get("/clients/"),
          api.get("/products/"),
        ]);

      setQuotations(
        Array.isArray(quotationsRes.data)
          ? quotationsRes.data
          : []
      );

      setClients(
        Array.isArray(clientsRes.data)
          ? clientsRes.data
          : []
      );

      setProducts(
        Array.isArray(productsRes.data)
          ? productsRes.data
          : []
      );
    } catch (err) {
      setError(getError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const filteredQuotations = useMemo(() => {
    const term = search.toLowerCase().trim();

    if (!term) return quotations;

    return quotations.filter((quotation) =>
      [
        quotation.id,
        quotation.cliente_nombre,
        quotation.servicio_id,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(term)
    );
  }, [quotations, search]);

  const formSubtotal = useMemo(
    () =>
      form.items.reduce((total, item) => {
        const quantity = Number(item.cantidad);
        const price = Number(item.precio_unitario);

        if (
          !Number.isFinite(quantity) ||
          !Number.isFinite(price)
        ) {
          return total;
        }

        return total + quantity * price;
      }, 0),
    [form.items]
  );

  const updateForm = (field, value) => {
    setForm((previous) => ({
      ...previous,
      [field]: value,
    }));
  };

  const loadServices = async (clientId) => {
    setServices([]);

    if (!clientId || !canViewServices) return;

    setLoadingServices(true);

    try {
      const response = await api.get("/services/", {
        params: { cliente_id: clientId },
      });

      setServices(
        Array.isArray(response.data) ? response.data : []
      );
    } catch (err) {
      setError(
        "No se pudieron cargar los servicios: " +
          getError(err)
      );
    } finally {
      setLoadingServices(false);
    }
  };

  const handleClientChange = (clientId) => {
    setForm((previous) => ({
      ...previous,
      cliente_id: clientId,
      servicio_id: "",
    }));

    loadServices(clientId);
  };

  const handleProductChange = (index, productId) => {
    const product = products.find(
      (item) => String(item.id) === String(productId)
    );

    setForm((previous) => {
      const items = [...previous.items];

      items[index] = {
        ...items[index],
        producto_id: productId,
        concepto: product ? product.nombre : "",
        precio_unitario: product
          ? String(product.precio_venta ?? 0)
          : "0",
      };

      return { ...previous, items };
    });
  };

  const updateItem = (index, field, value) => {
    setForm((previous) => {
      const items = [...previous.items];

      items[index] = {
        ...items[index],
        [field]: value,
      };

      return { ...previous, items };
    });
  };

  const addItem = () => {
    setForm((previous) => ({
      ...previous,
      items: [...previous.items, emptyItem()],
    }));
  };

  const removeItem = (index) => {
    setForm((previous) => ({
      ...previous,
      items: previous.items.filter((_, i) => i !== index),
    }));
  };

  const resetForm = () => {
    setForm({
      cliente_id: "",
      servicio_id: "",
      descripcion: "",
      observaciones: "",
      items: [emptyItem()],
    });

    setServices([]);
    setError("");
    setShowForm(false);
  };

  const createQuotation = async (event) => {
    event.preventDefault();
    setError("");

    if (!canCreate) {
      setError("No tienes permiso para crear cotizaciones.");
      return;
    }

    if (!form.cliente_id) {
      setError("Selecciona un cliente.");
      return;
    }

    const validItems = [];

    for (const item of form.items) {
      const concept = item.concepto.trim();

      // Permite dejar filas completamente vacías.
      if (!concept) {
        if (
          item.producto_id ||
          Number(item.cantidad) !== 1 ||
          Number(item.precio_unitario) !== 0
        ) {
          setError(
            "Completa el concepto o elimina la fila vacía."
          );
          return;
        }

        continue;
      }

      const quantity = Number(item.cantidad);
      const price = Number(item.precio_unitario);

      if (
        !Number.isFinite(quantity) ||
        quantity <= 0 ||
        !Number.isFinite(price) ||
        price < 0
      ) {
        setError(
          "Verifica que las cantidades sean mayores que cero y los precios no sean negativos."
        );
        return;
      }

      validItems.push({
        producto_id: item.producto_id
          ? Number(item.producto_id)
          : null,
        concepto: concept,
        cantidad: quantity,
        precio_unitario: price,
      });
    }

    if (!form.servicio_id && validItems.length === 0) {
      setError(
        "Agrega al menos un concepto o selecciona un servicio."
      );
      return;
    }

    const payload = {
      cliente_id: Number(form.cliente_id),
      servicio_id: form.servicio_id
        ? Number(form.servicio_id)
        : null,
      descripcion: form.descripcion.trim() || null,
      observaciones: form.observaciones.trim() || null,
      items: validItems,
    };

    setSaving(true);

    try {
      await api.post("/quotations/", payload);
      resetForm();
      await loadData();
    } catch (err) {
      setError(getError(err));
    } finally {
      setSaving(false);
    }
  };

  const openDetail = async (quotation) => {
    setSelectedQuotation(null);
    setLoadingDetail(true);
    setError("");

    try {
      const response = await api.get(
        `/quotations/${quotation.id}`
      );

      setSelectedQuotation(response.data);
    } catch (err) {
      setError(getError(err));
    } finally {
      setLoadingDetail(false);
    }
  };

  const downloadPDF = async (quotationId) => {
    setDownloading(true);
    setError("");

    try {
      const response = await api.get(
        `/quotations/${quotationId}/pdf`,
        { responseType: "blob" }
      );

      const url = window.URL.createObjectURL(
        new Blob([response.data], {
          type: "application/pdf",
        })
      );

      const link = document.createElement("a");
      link.href = url;
      link.download = `cotizacion_${quotationId}.pdf`;

      document.body.appendChild(link);
      link.click();
      link.remove();

      window.URL.revokeObjectURL(url);
    } catch (err) {
      setError("No se pudo descargar el PDF.");
    } finally {
      setDownloading(false);
    }
  };

  const closeDetail = () => {
    setSelectedQuotation(null);
  };

  return (
    <div className="space-y-6">
      {/* ENCABEZADO */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-indigo-100 p-3 text-indigo-700">
            <FileText size={25} />
          </div>

          <div>
            <h1 className="text-2xl font-bold text-slate-800">
              Cotizaciones
            </h1>
            <p className="text-sm text-slate-500">
              Gestión y generación de cotizaciones de clientes.
            </p>
          </div>
        </div>

        <div className="flex gap-2">
          <button
            onClick={loadData}
            disabled={loading}
            className="flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw
              size={16}
              className={loading ? "animate-spin" : ""}
            />
            Actualizar
          </button>

          {canCreate && (
            <button
              onClick={() => {
                setError("");
                setShowForm(true);
              }}
              className="flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
            >
              <Plus size={17} />
              Nueva cotización
            </button>
          )}
        </div>
      </div>

      {/* ERROR */}
      {error && (
        <div className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <AlertCircle size={19} className="mt-0.5 shrink-0" />
          <span className="flex-1">{error}</span>
          <button onClick={() => setError("")}>
            <X size={17} />
          </button>
        </div>
      )}

      {/* INDICADORES */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-sm text-slate-500">
            Total de cotizaciones
          </p>
          <p className="mt-1 text-2xl font-bold text-slate-800">
            {quotations.length}
          </p>
          <FileText className="mt-2 text-indigo-600" size={25} />
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-sm text-slate-500">
            Importe acumulado
          </p>
          <p className="mt-1 text-2xl font-bold text-slate-800">
            {formatMoney(
              quotations.reduce(
                (sum, item) => sum + Number(item.total || 0),
                0
              )
            )}
          </p>
          <CircleDollarSign
            className="mt-2 text-emerald-600"
            size={25}
          />
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-sm text-slate-500">
            Clientes registrados
          </p>
          <p className="mt-1 text-2xl font-bold text-slate-800">
            {clients.length}
          </p>
          <User className="mt-2 text-blue-600" size={25} />
        </div>
      </div>

      {/* LISTADO */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-semibold text-slate-800">
              Historial de cotizaciones
            </h2>
            <p className="text-xs text-slate-500">
              Consulta los documentos generados.
            </p>
          </div>

          <div className="relative w-full sm:max-w-xs">
            <Search
              size={17}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar cotización o cliente..."
              className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            />
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-3 p-12 text-slate-500">
            <Loader2 className="animate-spin" size={22} />
            Cargando cotizaciones...
          </div>
        ) : filteredQuotations.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-12 text-center">
            <ClipboardList
              size={42}
              className="mb-3 text-slate-300"
            />
            <p className="font-medium text-slate-700">
              No hay cotizaciones para mostrar
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Registra una nueva cotización para comenzar.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3">Código</th>
                  <th className="px-5 py-3">Cliente</th>
                  <th className="px-5 py-3">Servicio</th>
                  <th className="px-5 py-3">Fecha</th>
                  <th className="px-5 py-3 text-right">Total</th>
                  <th className="px-5 py-3 text-center">Acciones</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {filteredQuotations.map((quotation) => (
                  <tr key={quotation.id} className="hover:bg-slate-50">
                    <td className="whitespace-nowrap px-5 py-4 font-semibold text-indigo-700">
                      COT-{String(quotation.id).padStart(6, "0")}
                    </td>

                    <td className="px-5 py-4 font-medium text-slate-700">
                      {quotation.cliente_nombre}
                    </td>

                    <td className="px-5 py-4 text-slate-600">
                      {quotation.servicio_id
                        ? `Servicio #${quotation.servicio_id}`
                        : "Sin servicio"}
                    </td>

                    <td className="whitespace-nowrap px-5 py-4 text-slate-500">
                      {formatDate(quotation.created_at)}
                    </td>

                    <td className="whitespace-nowrap px-5 py-4 text-right font-semibold text-slate-800">
                      {formatMoney(quotation.total)}
                    </td>

                    <td className="px-5 py-4">
                      <div className="flex justify-center gap-2">
                        <button
                          onClick={() => openDetail(quotation)}
                          title="Ver detalle"
                          className="rounded-lg p-2 text-indigo-600 hover:bg-indigo-50"
                        >
                          <Eye size={18} />
                        </button>

                        <button
                          onClick={() => downloadPDF(quotation.id)}
                          title="Descargar PDF"
                          disabled={downloading}
                          className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 disabled:opacity-50"
                        >
                          <Download size={18} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* FORMULARIO */}
      {showForm && canCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-3 sm:p-6">
          <div className="my-auto w-full max-w-4xl overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-lg font-bold text-slate-800">
                  Nueva cotización
                </h2>
                <p className="text-sm text-slate-500">
                  Registra los conceptos y precios.
                </p>
              </div>

              <button
                onClick={resetForm}
                disabled={saving}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
              >
                <X size={21} />
              </button>
            </div>

            <form onSubmit={createQuotation}>
              <div className="max-h-[70vh] space-y-5 overflow-y-auto p-6">
                <div>
                  <label className="mb-2 block text-sm font-semibold text-slate-700">
                    Cliente *
                  </label>

                  <select
                    required
                    value={form.cliente_id}
                    onChange={(e) =>
                      handleClientChange(e.target.value)
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-indigo-500"
                  >
                    <option value="">Seleccionar cliente</option>
                    {clients.map((client) => (
                      <option key={client.id} value={client.id}>
                        {client.nombres} {client.apellidos} -{" "}
                        {client.documento}
                      </option>
                    ))}
                  </select>
                </div>

                {/* SERVICIO */}
                <div>
                  <label className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-700">
                    <Wrench size={16} />
                    Servicio existente (opcional)
                  </label>

                  {canViewServices ? (
                    <>
                      <select
                        value={form.servicio_id}
                        disabled={
                          !form.cliente_id || loadingServices
                        }
                        onChange={(e) =>
                          updateForm("servicio_id", e.target.value)
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-indigo-500 disabled:bg-slate-100"
                      >
                        <option value="">
                          {loadingServices
                            ? "Cargando servicios..."
                            : "Sin servicio asociado"}
                        </option>

                        {services.map((service) => (
                          <option
                            key={service.id}
                            value={service.id}
                          >
                            #{service.id} - {service.tipo_servicio} -{" "}
                            {formatMoney(service.monto)}
                          </option>
                        ))}
                      </select>

                      <p className="mt-1 text-xs text-slate-500">
                        Al seleccionar un servicio, se incorporarán
                        automáticamente sus productos registrados y
                        el monto de mano de obra.
                      </p>
                    </>
                  ) : (
                    <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-500">
                      No tienes permiso para consultar servicios.
                      Puedes crear una cotización con conceptos manuales.
                    </p>
                  )}
                </div>

                <div>
                  <label className="mb-2 block text-sm font-semibold text-slate-700">
                    Descripción
                  </label>

                  <textarea
                    rows={2}
                    value={form.descripcion}
                    onChange={(e) =>
                      updateForm("descripcion", e.target.value)
                    }
                    placeholder="Descripción general de la cotización..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                  />
                </div>

                {/* CONCEPTOS */}
                <div className="rounded-xl border border-slate-200">
                  <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <h3 className="flex items-center gap-2 font-semibold text-slate-800">
                        <Package size={17} />
                        Productos y conceptos adicionales
                      </h3>
                      <p className="text-xs text-slate-500">
                        No vuelvas a ingresar productos que ya estén
                        registrados en el servicio seleccionado.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={addItem}
                      className="flex items-center justify-center gap-2 rounded-lg border border-indigo-200 px-3 py-2 text-sm font-medium text-indigo-700 hover:bg-indigo-50"
                    >
                      <Plus size={16} />
                      Agregar concepto
                    </button>
                  </div>

                  <div className="space-y-4 p-4">
                    {form.items.map((item, index) => (
                      <div
                        key={index}
                        className="rounded-lg border border-slate-200 bg-slate-50 p-3"
                      >
                        <div className="mb-3 flex items-center justify-between">
                          <span className="text-sm font-semibold text-slate-700">
                            Concepto {index + 1}
                          </span>

                          {form.items.length > 1 && (
                            <button
                              type="button"
                              onClick={() => removeItem(index)}
                              className="rounded p-1.5 text-red-500 hover:bg-red-50"
                              title="Eliminar concepto"
                            >
                              <Trash2 size={17} />
                            </button>
                          )}
                        </div>

                        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                          <div className="md:col-span-2">
                            <label className="mb-1 block text-xs font-medium text-slate-600">
                              Producto del inventario (opcional)
                            </label>

                            <select
                              value={item.producto_id}
                              onChange={(e) =>
                                handleProductChange(
                                  index,
                                  e.target.value
                                )
                              }
                              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                            >
                              <option value="">
                                Concepto manual
                              </option>

                              {products.map((product) => (
                                <option
                                  key={product.id}
                                  value={product.id}
                                >
                                  {product.nombre} - Stock:{" "}
                                  {product.stock}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="md:col-span-2">
                            <label className="mb-1 block text-xs font-medium text-slate-600">
                              Concepto
                            </label>

                            <input
                              value={item.concepto}
                              onChange={(e) =>
                                updateItem(
                                  index,
                                  "concepto",
                                  e.target.value
                                )
                              }
                              placeholder="Nombre o descripción del concepto"
                              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                            />
                          </div>

                          <div>
                            <label className="mb-1 block text-xs font-medium text-slate-600">
                              Cantidad
                            </label>

                            <input
                              type="number"
                              min="0.01"
                              step="0.01"
                              value={item.cantidad}
                              onChange={(e) =>
                                updateItem(
                                  index,
                                  "cantidad",
                                  e.target.value
                                )
                              }
                              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                            />
                          </div>

                          <div>
                            <label className="mb-1 block text-xs font-medium text-slate-600">
                              Precio unitario (S/)
                            </label>

                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={item.precio_unitario}
                              onChange={(e) =>
                                updateItem(
                                  index,
                                  "precio_unitario",
                                  e.target.value
                                )
                              }
                              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                            />
                          </div>
                        </div>

                        <div className="mt-3 text-right text-sm font-semibold text-slate-700">
                          Importe:{" "}
                          {formatMoney(
                            Number(item.cantidad || 0) *
                              Number(item.precio_unitario || 0)
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="mb-2 block text-sm font-semibold text-slate-700">
                    Observaciones
                  </label>

                  <textarea
                    rows={2}
                    value={form.observaciones}
                    onChange={(e) =>
                      updateForm("observaciones", e.target.value)
                    }
                    placeholder="Condiciones, vigencia u otras observaciones..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                  />
                </div>

                <div className="flex items-center justify-between rounded-xl bg-indigo-50 p-4">
                  <div>
                    <p className="text-sm text-indigo-700">
                      Subtotal de conceptos adicionales
                    </p>
                    <p className="text-xs text-indigo-500">
                      El importe del servicio se calculará en el backend.
                    </p>
                  </div>

                  <p className="text-xl font-bold text-indigo-800">
                    {formatMoney(formSubtotal)}
                  </p>
                </div>
              </div>

              <div className="flex flex-col-reverse gap-2 border-t border-slate-200 bg-slate-50 p-4 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={resetForm}
                  disabled={saving}
                  className="rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                >
                  Cancelar
                </button>

                <button
                  type="submit"
                  disabled={saving || loadingServices}
                  className="flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {saving ? (
                    <>
                      <Loader2 size={17} className="animate-spin" />
                      Guardando...
                    </>
                  ) : (
                    <>
                      <FileText size={17} />
                      Crear cotización
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DETALLE */}
      {(selectedQuotation || loadingDetail) && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-slate-950/50 p-3 sm:p-6">
          <div className="my-auto w-full max-w-3xl overflow-hidden rounded-2xl bg-white shadow-2xl">
            {loadingDetail ? (
              <div className="flex items-center justify-center gap-3 p-16 text-slate-500">
                <Loader2 size={23} className="animate-spin" />
                Cargando detalle...
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between border-b border-slate-200 p-5">
                  <div>
                    <h2 className="font-bold text-slate-800">
                      Detalle de cotización
                    </h2>
                    <p className="text-sm text-slate-500">
                      COT-
                      {String(selectedQuotation.id).padStart(6, "0")}
                    </p>
                  </div>

                  <button
                    onClick={closeDetail}
                    className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
                  >
                    <X size={20} />
                  </button>
                </div>

                <div className="max-h-[65vh] space-y-5 overflow-y-auto p-5">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="rounded-lg bg-slate-50 p-4">
                      <p className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase text-slate-500">
                        <User size={15} />
                        Cliente
                      </p>

                      <p className="font-semibold text-slate-800">
                        {selectedQuotation.cliente_nombre}
                      </p>

                      <p className="mt-1 text-sm text-slate-500">
                        {selectedQuotation.cliente_documento ||
                          "Documento no registrado"}
                      </p>

                      <p className="mt-1 text-sm text-slate-500">
                        {selectedQuotation.cliente_direccion ||
                          "Dirección no registrada"}
                      </p>
                    </div>

                    <div className="rounded-lg bg-slate-50 p-4">
                      <p className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase text-slate-500">
                        <CalendarDays size={15} />
                        Información
                      </p>

                      <p className="text-sm text-slate-700">
                        Fecha: {formatDate(selectedQuotation.created_at)}
                      </p>

                      <p className="mt-2 text-sm text-slate-700">
                        Servicio asociado:{" "}
                        {selectedQuotation.servicio_id
                          ? `#${selectedQuotation.servicio_id}`
                          : "Ninguno"}
                      </p>
                    </div>
                  </div>

                  {selectedQuotation.descripcion && (
                    <div>
                      <h3 className="mb-2 text-sm font-semibold text-slate-700">
                        Descripción
                      </h3>
                      <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600">
                        {selectedQuotation.descripcion}
                      </p>
                    </div>
                  )}

                  <div>
                    <h3 className="mb-3 font-semibold text-slate-800">
                      Conceptos cotizados
                    </h3>

                    <div className="overflow-x-auto rounded-lg border border-slate-200">
                      <table className="w-full text-sm">
                        <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                          <tr>
                            <th className="px-3 py-3 text-left">
                              Concepto
                            </th>
                            <th className="px-3 py-3 text-right">
                              Cantidad
                            </th>
                            <th className="px-3 py-3 text-right">
                              Precio
                            </th>
                            <th className="px-3 py-3 text-right">
                              Importe
                            </th>
                          </tr>
                        </thead>

                        <tbody className="divide-y divide-slate-100">
                          {(selectedQuotation.items || []).map(
                            (item) => (
                              <tr key={item.id}>
                                <td className="px-3 py-3 text-slate-700">
                                  {item.concepto}
                                </td>
                                <td className="px-3 py-3 text-right">
                                  {Number(item.cantidad).toFixed(2)}
                                </td>
                                <td className="px-3 py-3 text-right">
                                  {formatMoney(item.precio_unitario)}
                                </td>
                                <td className="px-3 py-3 text-right font-medium">
                                  {formatMoney(item.subtotal)}
                                </td>
                              </tr>
                            )
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {selectedQuotation.observaciones && (
                    <div>
                      <h3 className="mb-2 text-sm font-semibold text-slate-700">
                        Observaciones
                      </h3>
                      <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600">
                        {selectedQuotation.observaciones}
                      </p>
                    </div>
                  )}

                  <div className="flex items-center justify-between rounded-xl bg-indigo-50 p-4">
                    <span className="font-semibold text-indigo-800">
                      TOTAL
                    </span>
                    <span className="text-xl font-bold text-indigo-800">
                      {formatMoney(selectedQuotation.total)}
                    </span>
                  </div>
                </div>

                <div className="flex flex-col-reverse gap-2 border-t border-slate-200 bg-slate-50 p-4 sm:flex-row sm:justify-end">
                  <button
                    onClick={closeDetail}
                    className="rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
                  >
                    Cerrar
                  </button>

                  <button
                    onClick={() =>
                      downloadPDF(selectedQuotation.id)
                    }
                    disabled={downloading}
                    className="flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                  >
                    {downloading ? (
                      <Loader2 size={17} className="animate-spin" />
                    ) : (
                      <Download size={17} />
                    )}
                    Descargar PDF
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default Quotations;
