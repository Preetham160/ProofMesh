from app.main import create_app
from tests.conftest import api_client, test_settings


def test_health_reports_a_migrated_database(client):
    response = client.get("/health")

    assert response.status_code == 200
    assert response.json() == {
        "status": "ok",
        "version": "0.1.0",
        "database": {"reachable": True, "schema_revision": "0002", "search_index": True},
    }


def test_health_fails_when_the_database_is_not_migrated(tmp_path):
    settings = test_settings(f"sqlite:///{tmp_path / 'empty.db'}")

    with api_client(create_app(settings)) as client:
        response = client.get("/health")

    assert response.status_code == 503
    assert response.json()["status"] == "unavailable"
    assert response.json()["database"]["search_index"] is False


def test_errors_share_one_shape(client):
    response = client.get("/no-such-route")

    assert response.status_code == 404
    assert response.json() == {"error": {"code": "http_error", "message": "Not Found"}}
