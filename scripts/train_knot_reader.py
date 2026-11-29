"""Entrena en CUDA y exporta un lector de cuerdas sintéticas al navegador."""
from __future__ import annotations

import argparse
import json
from collections import Counter
from pathlib import Path

import numpy as np
import onnx
import onnxruntime as ort
import torch
from PIL import Image, ImageDraw
from torch import nn
from torch.nn import functional as F

from knotzero.config import PATHS
from knotzero.data.lakehouse import connect

WIDTH, BAND, PLACES = 64, 32, 6
HEIGHT = BAND * PLACES
CLASSES, BATCH = 10, 128
POWERS = 10 ** np.arange(PLACES - 1, -1, -1)


def render(value: int, rng: np.random.Generator) -> Image.Image:
    """Dibuja nudos simples por posición y nudo largo o en ocho en unidades."""
    bg = int(rng.integers(145, 241))
    strand = int(rng.integers(32, bg - 44))
    image = Image.new("L", (WIDTH * 2, HEIGHT * 2), bg)
    draw = ImageDraw.Draw(image)
    center = int(rng.integers(WIDTH - 13, WIDTH + 14))
    lean = int(rng.integers(-10, 11))
    thickness = int(rng.integers(3, 9))

    def x_at(y: float) -> float:
        return center + lean * (y / (2 * HEIGHT) - 0.5)

    draw.line([(x_at(6), 6), (x_at(2 * HEIGHT - 7), 2 * HEIGHT - 7)], fill=strand, width=thickness)
    for row, digit in enumerate(value // POWERS % CLASSES):
        y = (2 * row + 1) * BAND + int(rng.integers(-4, 5))
        x = x_at(y)
        if digit == 0:
            continue
        width = thickness + int(rng.integers(10, 17))
        knot = max(0, strand + int(rng.integers(-18, 19)))
        if row < PLACES - 1:
            gap = float(rng.uniform(4.9, 5.9))
            for index in range(digit):
                point = y + (index - (digit - 1) / 2) * gap
                draw.ellipse((x - width / 2, point - 2.4, x + width / 2, point + 2.4), fill=knot)
        elif digit == 1:
            draw.ellipse((x - width / 2, y - 10, x + width / 2, y + 2), outline=knot, width=4)
            draw.ellipse((x - width / 2, y - 2, x + width / 2, y + 10), outline=knot, width=4)
        else:
            half = digit * 2.6 + 3
            draw.rounded_rectangle((x - width / 2, y - half, x + width / 2, y + half),
                                   radius=width / 3, fill=knot)
            for turn in np.linspace(y - half + 3, y + half - 3, digit):
                draw.line([(x - width / 2 + 2, turn + 1), (x + width / 2 - 2, turn - 1)],
                          fill=min(bg, knot + 43), width=2)
    pixels = np.asarray(image.resize((WIDTH, HEIGHT), Image.Resampling.LANCZOS))
    light = rng.uniform(-14, 14) * np.linspace(-1, 1, WIDTH, dtype=np.float32)
    noise = rng.normal(0, rng.uniform(1, 7), pixels.shape).astype(np.float32)
    return Image.fromarray(np.clip(pixels + light + noise, 0, 255).astype(np.uint8))


def corpus_split(seed: int) -> list[list[tuple[str, int]]]:
    with connect(read_only=True) as con:
        records = con.execute("""
            SELECT quipu_id, CAST(value AS INTEGER)
            FROM gold.pendant
            WHERE source = 'corpus' AND value_known AND value = FLOOR(value)
                  AND value >= 0 AND value < ?
            ORDER BY quipu_id, ficha_id, position
        """, [CLASSES ** PLACES]).fetchall()
    groups = np.array(sorted({quipu_id for quipu_id, _ in records}))
    np.random.default_rng(seed).shuffle(groups)
    held = len(groups) // 5
    val = len(groups) // 10
    test_ids, val_ids = set(groups[:held]), set(groups[held:held + val])
    parts = [[], [], []]
    for quipu_id, value in records:
        part = 2 if quipu_id in test_ids else 1 if quipu_id in val_ids else 0
        parts[part].append((quipu_id, value))
    return parts


def images(values: np.ndarray, seed: int) -> np.ndarray:
    rng = np.random.default_rng(seed)
    return np.stack([np.asarray(render(int(value), rng)) for value in values])[:, None]


class Reader(nn.Module):
    def __init__(self) -> None:
        super().__init__()
        self.features = nn.Sequential(
            nn.Conv2d(1, 12, 5, stride=2, padding=2), nn.ReLU(),
            nn.Conv2d(12, 24, 3, padding=1), nn.ReLU(), nn.MaxPool2d(2),
            nn.Conv2d(24, 32, 3, padding=1), nn.ReLU(), nn.MaxPool2d(2),
            nn.Conv2d(32, 40, 3, padding=1), nn.ReLU(),
            nn.AdaptiveAvgPool2d((PLACES, 2)),
        )
        self.digits = nn.Sequential(nn.Linear(80, 48), nn.ReLU(), nn.Linear(48, CLASSES))

    def forward(self, pixel: torch.Tensor) -> torch.Tensor:
        bands = self.features(pixel).permute(0, 2, 1, 3).flatten(2)
        return self.digits(bands)


def tensor(array: np.ndarray, device: str = "cuda") -> torch.Tensor:
    return torch.from_numpy(array).to(device)


@torch.inference_mode()
def predict(model: Reader, pixel: torch.Tensor) -> np.ndarray:
    model.eval()
    return torch.cat([model(batch.float() / 255).argmax(dim=2) for batch in pixel.split(BATCH)]).cpu().numpy()


@torch.inference_mode()
def export(model: Reader, path: Path, test_images: np.ndarray) -> np.ndarray:
    model.eval().cpu()
    torch.onnx.export(model, torch.zeros(1, 1, HEIGHT, WIDTH), str(path),
                      input_names=["pixel"], output_names=["digits"], opset_version=17,
                      dynamic_axes={"pixel": {0: "batch"}, "digits": {0: "batch"}}, dynamo=False)
    onnx.checker.check_model(str(path))
    session = ort.InferenceSession(str(path), providers=["CPUExecutionProvider"])
    predictions = []
    for offset in range(0, len(test_images), BATCH):
        batch = test_images[offset:offset + BATCH].astype(np.float32) / 255
        scores = session.run(["digits"], {"pixel": batch})[0]
        torch_scores = model(torch.from_numpy(batch)).numpy()
        np.testing.assert_allclose(scores, torch_scores, rtol=1e-4, atol=2e-4)
        predictions.append(scores.argmax(axis=2))
    return np.concatenate(predictions)


def train(samples: int, epochs: int) -> None:
    if not torch.cuda.is_available():
        raise RuntimeError("El entrenamiento requiere PyTorch con CUDA.")
    run = json.loads((PATHS.web_data / "results.json").read_bytes())
    seed = int(run["meta"]["config"]["seed"])
    torch.manual_seed(seed)
    torch.set_num_threads(4)
    rng = np.random.default_rng(seed)
    train_rows, val_rows, test_rows = corpus_split(seed)
    observed = np.array([value for _, value in train_rows], dtype=np.int64)
    frequencies = Counter(observed)
    weights = np.array([frequencies[value] ** -0.5 for value in observed])
    values = rng.choice(observed, samples, replace=True, p=weights / weights.sum())
    targets = tensor(values[:, None] // POWERS % CLASSES)
    val = np.array([value for _, value in val_rows], dtype=np.int64)
    val_targets = val[:, None] // POWERS % CLASSES
    x = tensor(images(values, seed + 1))
    x_val = tensor(images(val, seed + 2))
    model = Reader().cuda()
    optimizer = torch.optim.AdamW(model.parameters(), lr=0.002)
    best, checkpoint = -1.0, None
    print(f"CUDA: {torch.cuda.get_device_name()} | {len(train_rows)} registros fuente de entrenamiento", flush=True)
    for epoch in range(epochs):
        model.train()
        for batch in torch.randperm(len(x), device="cuda").split(BATCH):
            optimizer.zero_grad(set_to_none=True)
            logits = model(x[batch].float() / 255)
            loss = F.cross_entropy(logits.flatten(0, 1), targets[batch].flatten())
            loss.backward()
            optimizer.step()
        accuracy = float((predict(model, x_val) == val_targets).all(axis=1).mean())
        if accuracy > best:
            best = accuracy
            checkpoint = {key: value.cpu().clone() for key, value in model.state_dict().items()}
        print(f"Época {epoch + 1}/{epochs} · número completo en validación sintética: {accuracy:.2%}", flush=True)

    model.load_state_dict(checkpoint)
    test = np.array([value for _, value in test_rows], dtype=np.int64)
    test_pixels = images(test, seed + 3)
    out = PATHS.root / "web/public/knot-reader"
    out.mkdir(parents=True, exist_ok=True)
    predictions = export(model, out / "reader.onnx", test_pixels)
    correct = predictions == test[:, None] // POWERS % CLASSES
    examples = []
    for index, minimum in enumerate((1, 10, 100, 1000)):
        chosen = int(rng.choice(np.flatnonzero((test >= minimum) & (test < minimum * 10))))
        file = f"sample-{index + 1}.png"
        Image.fromarray(test_pixels[chosen, 0]).save(out / file)
        examples.append({"file": file, "value": int(test[chosen])})
    metadata = {
        "run": run["meta"]["generated_at"], "seed": seed, "width": WIDTH, "height": HEIGHT,
        "places": PLACES, "classes": CLASSES, "test_renders": len(test),
        "test_quipus": len({key for key, _ in test_rows}), "train_renders": len(values),
        "exact_accuracy": float(correct.all(axis=1).mean()), "digit_accuracy": float(correct.mean()),
        "majority_accuracy": float((test == frequencies.most_common(1)[0][0]).mean()),
        "gpu": torch.cuda.get_device_name(), "epochs": epochs, "examples": examples,
    }
    (out / "metrics.json").write_text(json.dumps(metadata, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(metadata, ensure_ascii=False, indent=2), flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--samples", type=int, default=24000)
    parser.add_argument("--epochs", type=int, default=24)
    args = parser.parse_args()
    if args.samples < 1 or args.epochs < 1:
        parser.error("--samples y --epochs deben ser positivos")
    train(args.samples, args.epochs)
