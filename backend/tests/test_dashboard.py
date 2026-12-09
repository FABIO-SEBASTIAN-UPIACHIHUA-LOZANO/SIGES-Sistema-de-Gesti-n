from app.models.client import Client
from app.models.product import Product
from app.models.service import Service, ServiceStatus


def test_dashboard_real_counts_and_tenant_scope(client, auth_headers, test_context):
    _, Session, company_a, company_b = test_context
    db = Session()
    a_client = Client(empresa_id=company_a, nombres="A", apellidos="Client", documento="D-A", telefono="1")
    b_client = Client(empresa_id=company_b, nombres="B", apellidos="Client", documento="D-B", telefono="2")
    db.add_all([a_client, b_client])
    db.flush()
    db.add_all([
        Service(empresa_id=company_a, cliente_id=a_client.id, tipo_servicio="T", descripcion="received", estado=ServiceStatus.RECIBIDO, monto=10),
        Service(empresa_id=company_b, cliente_id=b_client.id, tipo_servicio="T", descripcion="done", estado=ServiceStatus.TERMINADO, monto=10),
        Product(empresa_id=company_a, nombre="Low", categoria="C", codigo="LOW", stock=1, stock_minimo=2, precio_compra=1, precio_venta=2),
    ])
    db.commit()
    db.close()
    stats = client.get("/api/dashboard/stats", headers=auth_headers()).json()
    assert stats["total_clientes"] == 1
    assert stats["servicios_pendientes"] == 1
    assert stats["servicios_terminados"] == 0
    assert stats["productos_stock_bajo"] == 1


def test_dashboard_requires_authentication(client):
    assert client.get("/api/dashboard/stats").status_code == 401
