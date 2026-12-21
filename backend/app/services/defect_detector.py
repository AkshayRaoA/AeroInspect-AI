from pathlib import Path
from threading import Lock
from time import perf_counter

from PIL import Image, ImageOps
from ultralytics import YOLO


PROJECT_ROOT = Path(__file__).resolve().parents[3]

MODEL_PATH = (
    PROJECT_ROOT
    / "ai"
    / "artifacts"
    / "models"
    / "best.pt"
)

DEVICE = "cpu"
IMAGE_SIZE = 800

_model = None
_model_lock = Lock()


def get_model():
    global _model

    with _model_lock:
        if _model is None:
            if not MODEL_PATH.is_file():
                raise FileNotFoundError(
                    f"Model not found: {MODEL_PATH}"
                )

            _model = YOLO(str(MODEL_PATH))

    return _model


def detect_defects(
    image_path,
    annotated_path=None,
    confidence=0.25
):
    if not 0.0 <= confidence <= 1.0:
        raise ValueError("Invalid confidence threshold")

    image_path = Path(image_path)

    with Image.open(image_path) as source:
        image = ImageOps.exif_transpose(source).convert("RGB")

    width, height = image.size

    model = get_model()

    started = perf_counter()

    with _model_lock:
        result = model.predict(
            source=image,
            imgsz=IMAGE_SIZE,
            conf=confidence,
            device=DEVICE,
            verbose=False
        )[0]

    elapsed_ms = (perf_counter() - started) * 1000

    detections = []

    counts = {
        "crack": 0,
        "spalling": 0,
        "moisture": 0
    }

    if result.boxes is not None:

        boxes = result.boxes.xyxy.cpu().tolist()
        classes = result.boxes.cls.cpu().tolist()
        scores = result.boxes.conf.cpu().tolist()

        for bbox, class_id, score in zip(
            boxes, classes, scores
        ):
            class_id = int(class_id)
            label = result.names[class_id]

            detections.append({
                "class_id": class_id,
                "label": label,
                "confidence": round(float(score), 4),
                "bbox": {
                    "x1": round(bbox[0], 2),
                    "y1": round(bbox[1], 2),
                    "x2": round(bbox[2], 2),
                    "y2": round(bbox[3], 2)
                }
            })

            counts[label] = counts.get(label, 0) + 1

    saved_annotation = None

    if annotated_path is not None:

        annotated_path = Path(annotated_path)

        annotated_path.parent.mkdir(
            parents=True,
            exist_ok=True
        )

        annotated_bgr = result.plot()

        annotated_rgb = annotated_bgr[:, :, ::-1].copy()

        Image.fromarray(annotated_rgb).save(
            annotated_path
        )

        saved_annotation = str(annotated_path)

    return {
        "model": "YOLO26n",
        "device": DEVICE,
        "image_width": width,
        "image_height": height,
        "total_defects": len(detections),
        "defect_counts": counts,
        "detections": detections,
        "processing_time_ms": round(elapsed_ms, 2),
        "annotated_image": saved_annotation
    }
