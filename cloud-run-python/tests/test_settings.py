import pytest

from src.settings import Settings


@pytest.mark.parametrize(
    ("google_cloud_project", "project", "expected"),
    [
        ("gcp-proj", None, "gcp-proj"),
        (None, "legacy-proj", "legacy-proj"),
        ("gcp-proj", "legacy-proj", "gcp-proj"),
        ("", "legacy-proj", "legacy-proj"),
    ],
    ids=[
        "reads_google_cloud_project",
        "falls_back_to_project",
        "prefers_google_cloud_project",
        "ignores_empty_google_cloud_project",
    ],
)
def test_settings_resolves_google_cloud_project(
    monkeypatch, google_cloud_project, project, expected
):
    for name, value in (
        ("GOOGLE_CLOUD_PROJECT", google_cloud_project),
        ("PROJECT", project),
    ):
        if value is None:
            monkeypatch.delenv(name, raising=False)
        else:
            monkeypatch.setenv(name, value)
    assert Settings().GOOGLE_CLOUD_PROJECT == expected
