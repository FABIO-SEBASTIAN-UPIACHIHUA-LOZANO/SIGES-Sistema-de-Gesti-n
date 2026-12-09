from unittest.mock import patch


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
