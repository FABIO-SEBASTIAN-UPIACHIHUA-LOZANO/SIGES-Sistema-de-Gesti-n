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


def test_permissions_and_company_isolation(client, auth_headers):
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
