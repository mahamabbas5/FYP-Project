import sys
from pathlib import Path
from unittest.mock import patch

import pytest
from mediapipe.tasks.python import vision
from fastapi.testclient import TestClient


SERVICE_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(SERVICE_DIR))


class _UnusedLandmarker:
    def detect(self, _image):
        raise AssertionError("Tests must provide a controlled landmark detector.")


with patch.object(
    vision.PoseLandmarker,
    "create_from_options",
    return_value=_UnusedLandmarker(),
):
    import main as service


@pytest.fixture
def ml_service():
    return service


@pytest.fixture
def client(ml_service):
    return TestClient(ml_service.app)
