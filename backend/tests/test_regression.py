from unittest.mock import patch

import pytest
from fastapi import HTTPException

from app.models.client import Client
from app.models.product import Product
from app.models.service import Service, ServiceStatus
from app.services.inventory_service import discount_inventory_for_service


def test_auth_valid_invalid_and_inactive(client):
    ok = client.post(
        "/api/auth/login",
        json={"email": "admin.a@example.com", "password": "AdminA123!"}
    )
    bad = client.post(
        "/api/auth/login",
        json={"email": "admin.a@example.com", "password": "wrong"}
    )
    inactive = client.post(
        "/api/auth/login",
        json={"email": "inactive@example.com", "password": "Inactive123!"}
    )

    assert ok.status_code == 200
    assert ok.json()["rol"] == "ADMIN"
    assert bad.status_code == 401
    assert inactive.status_code == 400


def test_permissions_and_company_isolation(client, auth_headers, test_context):
    seller = auth_headers("seller.a@example.com", "SellerA123!")

    denied = client.post(
        "/api/products/",
        headers=seller,
        json={
            "nombre": "X",
            "categoria": "C",
            "codigo": "X-1",
            "stock": 1,
            "precio_compra": 1,
            "precio_venta": 2
        }
    )
    assert denied.status_code == 403

    created = client.post(
        "/api/clients/",
        headers=seller,
        json={
            "nombres": "Solo",
            "apellidos": "A",
            "documento": "A-1",
            "telefono": "999"
        }
    )
    assert created.status_code == 201

    other = client.post(
        "/api/clients/",
        headers=auth_headers("admin.b@example.com", "AdminB123!"),
        json={
            "nombres": "B",
            "apellidos": "Empresa",
            "documento": "B-1",
            "telefono": "999"
        }
    )
    assert other.status_code == 201

    own = client.get("/api/clients/", headers=seller)
    assert own.status_code == 200
    assert {row["documento"] for row in own.json()} == {"A-1"}


def test_direct_upload_valid_text_rejected_and_write_failure(client):
    valid = client.post(
        "/api/uploads/file",
        files={"file": ("photo.jpg", b"jpeg-data", "image/jpeg")}
    )
    assert valid.status_code == 200
    assert valid.json()["url"].startswith("/static/uploads/")

    text = client.post(
        "/api/uploads/file",
        files={"file": ("note.txt", b"hello", "text/plain")}
    )
    assert text.status_code == 400

    with patch(
        "app.api.routes.uploads.aiofiles.open",
        side_effect=OSError("disk full")
    ):
        failed = client.post(
            "/api/uploads/file",
            files={"file": ("photo.jpg", b"x", "image/jpeg")}
        )

    assert failed.status_code == 500
    assert "disk full" in failed.json()["detail"]


def test_qr_session_lifecycle_and_missing(client):
    created = client.post("/api/uploads/session/create")
    session_id = created.json()["session_id"]

    assert created.status_code == 200
    assert created.json()["status"] == "PENDING"

    pending = client.get(f"/api/uploads/session/{session_id}")
    assert pending.json()["status"] == "PENDING"

    uploaded = client.post(
        f"/api/uploads/session/{session_id}/upload",
        files={"file": ("camera.png", b"png-data", "image/png")}
    )
    assert uploaded.status_code == 200
    assert uploaded.json()["status"] == "COMPLETED"

    completed = client.get(f"/api/uploads/session/{session_id}")
    assert completed.json()["status"] == "COMPLETED"

    missing = client.get("/api/uploads/session/not-found")
    assert missing.status_code == 404

    bad_file = client.post(
        f"/api/uploads/session/{session_id}/upload",
        files={"file": ("x.txt", b"x", "text/plain")}
    )
    assert bad_file.status_code == 400


def test_qr_upload_write_failure(client):
    session_id = client.post(
        "/api/uploads/session/create"
    ).json()["session_id"]

    with patch(
        "app.api.routes.uploads.aiofiles.open",
        side_effect=OSError("read-only")
    ):
        response = client.post(
            f"/api/uploads/session/{session_id}/upload",
            files={"file": ("x.jpg", b"x", "image/jpeg")}
        )

    assert response.status_code == 500
    assert "read-only" in response.json()["detail"]


def test_dashboard_real_counts_and_tenant_scope(client, auth_headers, test_context):
    _, Session, company_a, company_b = test_context
    db = Session()

    a_client = Client(
        empresa_id=company_a,
        nombres="A",
        apellidos="Client",
        documento="D-A",
        telefono="1"
    )
    b_client = Client(
        empresa_id=company_b,
        nombres="B",
        apellidos="Client",
        documento="D-B",
        telefono="2"
    )
    db.add_all([a_client, b_client])
    db.flush()

    db.add_all([
        Service(
            empresa_id=company_a,
            cliente_id=a_client.id,
            tipo_servicio="T",
            descripcion="received",
            estado=ServiceStatus.RECIBIDO,
            monto=10
        ),
        Service(
            empresa_id=company_b,
            cliente_id=b_client.id,
            tipo_servicio="T",
            descripcion="done",
            estado=ServiceStatus.TERMINADO,
            monto=10
        ),
        Product(
            empresa_id=company_a,
            nombre="Low",
            categoria="C",
            codigo="LOW",
            stock=1,
            stock_minimo=2,
            precio_compra=1,
            precio_venta=2
        ),
    ])
    db.commit()
    db.close()

    stats = client.get(
        "/api/dashboard/stats",
        headers=auth_headers()
    ).json()

    assert stats["total_clientes"] == 1
    assert stats["servicios_pendientes"] == 1
    assert stats["servicios_terminados"] == 0
    assert stats["productos_stock_bajo"] == 1


def test_dashboard_requires_authentication(client):
    response = client.get("/api/dashboard/stats")
    assert response.status_code == 401


def test_inventory_rules_decrease_and_reject_shortage(test_context):
    _, Session, company_a, _ = test_context
    db = Session()

    product = Product(
        empresa_id=company_a,
        nombre="SSD",
        categoria="R",
        codigo="SSD-1",
        stock=3,
        stock_minimo=1,
        precio_compra=10,
        precio_venta=20
    )
    db.add(product)
    db.commit()
    db.refresh(product)

    movement = discount_inventory_for_service(
        db, product.id, 2, 7, 7
    )
    assert movement.cantidad == 2
    assert db.get(Product, product.id).stock == 1

    with pytest.raises(HTTPException) as exc:
        discount_inventory_for_service(
            db, product.id, 2, 7, company_a
        )

    assert exc.value.status_code == 400
