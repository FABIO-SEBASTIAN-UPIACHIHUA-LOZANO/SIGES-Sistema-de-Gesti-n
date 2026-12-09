import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { AuthContext } from '../context/AuthContext';
import api from '../services/api';
import { Dashboard } from './Dashboard';

vi.mock('../services/api', () => ({ default: { get: vi.fn() } }));

const renderDashboard = () => render(
  <AuthContext.Provider value={{ user: { nombre: 'Ana', rol: 'ADMIN' } }}>
    <Dashboard />
  </AuthContext.Provider>
);

describe('Dashboard regression', () => {
  beforeEach(() => vi.clearAllMocks());

  it('renders API statistics and ends loading', async () => {
    api.get.mockResolvedValue({ data: { total_clientes: 4, ingresos_hoy: 12.5, productos_stock_bajo: 1, servicios_pendientes: 2, servicios_en_proceso: 3, servicios_terminados: 5 } });
    renderDashboard();
    expect(await screen.findByText('Dashboard')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText('4')).toBeInTheDocument());
    expect(screen.getByText('S/ 12.50')).toBeInTheDocument();
    expect(screen.getByText('Total Clientes')).toBeInTheDocument();
  });

  it('shows API failure and ends loading', async () => {
    api.get.mockRejectedValue({ response: { data: { detail: 'API unavailable' } } });
    renderDashboard();
    await waitFor(() => expect(screen.getByText('API unavailable')).toBeInTheDocument());
    expect(screen.queryByText('No se pudo cargar la informaciÃ³n del dashboard.')).not.toBeInTheDocument();
  });
});
