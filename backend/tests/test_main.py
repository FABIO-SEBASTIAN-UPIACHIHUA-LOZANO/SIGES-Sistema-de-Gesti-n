def test_login_success(client):
    response = client.post("/api/auth/login", json={
        "email": "admin@sistec.com",
        "password": "Admin123!"
    })
    assert response.status_code == 200
    data = response.json()
    assert "access_token" in data
    assert data["rol"] == "ADMIN"


def test_login_failure(client):
    response = client.post("/api/auth/login", json={
        "email": "admin@sistec.com",
        "password": "WrongPassword!"
    })
    assert response.status_code == 401
