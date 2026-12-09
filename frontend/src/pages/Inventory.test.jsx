import React from 'react';
import {
  render,
  screen,
  fireEvent,
  waitFor,
} from '@testing-library/react';
import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
} from 'vitest';

import { Inventory } from './Inventory';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';

vi.mock('../services/api', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
  },
}));

vi.mock('../context/AuthContext', () => ({
  useAuth: vi.fn(),
}));

const products = [
  {
    id: 1,
    nombre: 'Disco SSD',
    categoria: 'Almacenamiento',
    codigo: 'SSD-001',
    stock: 10,
    stock_minimo: 2,
    precio_compra: 80,
    precio_venta: 120,
  },
  {
    id: 2,
    nombre: 'Memoria RAM',
    categoria: 'Memorias',
    codigo: 'RAM-001',
    stock: 1,
    stock_minimo: 2,
    precio_compra: 40,
    precio_venta: 60,
  },
  {
    id: 3,
    nombre: 'Cable HDMI',
    categoria: 'Accesorios',
    codigo: 'HDMI-001',
    stock: 0,
    stock_minimo: 2,
    precio_compra: 10,
    precio_venta: 20,
  },
];

beforeEach(() => {
  vi.resetAllMocks();
  useAuth.mockReturnValue({ user: { rol: 'ADMIN' } });
  api.get.mockResolvedValue({ data: products });
});

describe('Regresión de Inventario', () => {
  it('carga productos y muestra sus estados de stock', async () => {
    render(<Inventory />);

    expect(
      (await screen.findAllByText('Disco SSD')).length
    ).toBeGreaterThan(0);

    expect(api.get).toHaveBeenCalledWith('/products/');
    expect(screen.getAllByText('Disponible').length)
      .toBeGreaterThan(0);
    expect(screen.getAllByText('Stock bajo').length)
      .toBeGreaterThan(0);
    expect(screen.getAllByText('Sin stock').length)
      .toBeGreaterThan(0);
  });

  it('filtra productos por su código', async () => {
    render(<Inventory />);
    await screen.findAllByText('Disco SSD');

    fireEvent.change(
      screen.getByPlaceholderText('Buscar producto...'),
      { target: { value: 'RAM-001' } }
    );

    await waitFor(() => {
      expect(screen.queryByText('Disco SSD'))
        .not.toBeInTheDocument();
      expect(screen.queryByText('Cable HDMI'))
        .not.toBeInTheDocument();
    });

    expect(screen.getAllByText('Memoria RAM').length)
      .toBeGreaterThan(0);
  });

  it('informa cuando una búsqueda no tiene resultados', async () => {
    render(<Inventory />);
    await screen.findAllByText('Disco SSD');

    fireEvent.change(
      screen.getByPlaceholderText('Buscar producto...'),
      { target: { value: 'producto-inexistente' } }
    );

    expect(
      await screen.findByText('No se encontraron productos')
    ).toBeInTheDocument();
  });

  it('muestra el estado de inventario vacío', async () => {
    api.get.mockResolvedValue({ data: [] });
    render(<Inventory />);

    expect(
      await screen.findByText('Todavía no hay productos')
    ).toBeInTheDocument();
  });

  it('permite reintentar después de un error de conexión', async () => {
    api.get
      .mockRejectedValueOnce(new Error('Sin conexión'))
      .mockResolvedValueOnce({ data: products });

    render(<Inventory />);

    expect(
      await screen.findByText('No se pudo conectar con el servidor.')
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', { name: 'Reintentar' })
    );

    await screen.findAllByText('Disco SSD');

    expect(api.get).toHaveBeenCalledTimes(2);
    expect(
      screen.queryByText('No se pudo cargar el inventario')
    ).not.toBeInTheDocument();
  });

  it('permite al administrador abrir y cancelar el formulario', async () => {
    render(<Inventory />);
    await screen.findAllByText('Disco SSD');

    fireEvent.click(
      screen.getByRole('button', { name: 'Nuevo producto' })
    );

    expect(
      screen.getByRole('heading', { name: 'Registrar producto' })
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', { name: 'Cancelar' })
    );

    expect(
      screen.queryByRole('heading', { name: 'Registrar producto' })
    ).not.toBeInTheDocument();

    expect(api.post).not.toHaveBeenCalled();
  });

  it('oculta la creación de productos al vendedor', async () => {
    useAuth.mockReturnValue({ user: { rol: 'VENDEDOR' } });
    render(<Inventory />);
    await screen.findAllByText('Disco SSD');

    expect(
      screen.queryByRole('button', { name: 'Nuevo producto' })
    ).not.toBeInTheDocument();
  });
});