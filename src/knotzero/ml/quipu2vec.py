"""Quipu2Vec: representación autosupervisada de fichas con un Transformer (estilo BERT).

Cada colgante es un token con: log(1+valor) (o máscara si es desconocido), color Ascher,
inicio de grupo y subsidiarias. El modelo aprende a reconstruir valores y colores ocultos
(masked modeling, Devlin et al., 2019). El embedding de una ficha es el promedio de sus tokens.

Uso como SEÑAL SECUNDARIA: vecinos de Huánuco en el espacio aprendido y una "galaxia" 3D
(UMAP). El ranking oficial no depende de este modelo; sólo lo contrasta.
"""
from __future__ import annotations

import json
import logging
import math
import time
from dataclasses import asdict, dataclass

import numpy as np
import torch
from torch import nn

from knotzero.config import PATHS
from knotzero.core.fichas import ColorCodec, Ficha, load_fichas
from knotzero.data.lakehouse import connect

log = logging.getLogger(__name__)
PAD, MASK_COLOR, UNK_COLOR = 0, 1, 2  # ids reservados de color


@dataclass(frozen=True)
class TrainConfig:
    d_model: int = 96
    n_heads: int = 4
    n_layers: int = 3
    max_len: int = 256
    stride: int = 128
    mask_prob: float = 0.15
    epochs: int = 60
    batch_size: int = 64
    lr: float = 3e-4
    weight_decay: float = 0.01
    seed: int = 20261128


def _windows(f: Ficha, color_ids: np.ndarray, cfg: TrainConfig) -> list[dict]:
    """Corta fichas largas en ventanas solapadas de `max_len` colgantes."""
    v = np.where(f.known, np.log1p(np.nan_to_num(f.values)), 0.0).astype(np.float32)
    starts = np.zeros(f.n, dtype=np.int64)
    starts[f.group_starts] = 1
    subs = np.minimum(f.subsidiaries, 5).astype(np.int64)
    out = []
    for s in range(0, max(f.n - cfg.max_len, 0) + 1, cfg.stride):
        e = min(s + cfg.max_len, f.n)
        out.append({"ficha_id": f.ficha_id, "v": v[s:e], "k": f.known[s:e], "c": color_ids[s:e],
                    "g": starts[s:e], "s": subs[s:e]})
        if e == f.n:
            break
    return out


def _collate(items: list[dict], max_len: int) -> dict[str, torch.Tensor]:
    B = len(items)
    L = min(max_len, max(len(it["v"]) for it in items))
    t = {
        "v": torch.zeros(B, L), "k": torch.zeros(B, L, dtype=torch.bool),
        "c": torch.zeros(B, L, dtype=torch.long), "g": torch.zeros(B, L, dtype=torch.long),
        "s": torch.zeros(B, L, dtype=torch.long), "pad": torch.ones(B, L, dtype=torch.bool),
    }
    for i, it in enumerate(items):
        n = len(it["v"])
        t["v"][i, :n] = torch.from_numpy(it["v"])
        t["k"][i, :n] = torch.from_numpy(it["k"])
        t["c"][i, :n] = torch.from_numpy(it["c"])
        t["g"][i, :n] = torch.from_numpy(it["g"])
        t["s"][i, :n] = torch.from_numpy(it["s"])
        t["pad"][i, :n] = False
    return t


class Quipu2Vec(nn.Module):
    def __init__(self, n_colors: int, cfg: TrainConfig) -> None:
        super().__init__()
        d = cfg.d_model
        self.value = nn.Sequential(nn.Linear(2, d), nn.GELU(), nn.Linear(d, d))
        self.color = nn.Embedding(n_colors, d, padding_idx=PAD)
        self.group = nn.Embedding(2, d)
        self.subs = nn.Embedding(6, d)
        self.pos = nn.Embedding(cfg.max_len, d)
        layer = nn.TransformerEncoderLayer(d, cfg.n_heads, 4 * d, dropout=0.1, batch_first=True,
                                           norm_first=True)
        self.encoder = nn.TransformerEncoder(layer, cfg.n_layers)
        self.norm = nn.LayerNorm(d)
        self.value_head = nn.Linear(d, 1)
        self.color_head = nn.Linear(d, n_colors)

    def forward(self, v, k, c, g, s, pad):
        L = v.shape[1]
        x = (self.value(torch.stack([v * k, k.float()], -1)) + self.color(c) + self.group(g)
             + self.subs(s) + self.pos(torch.arange(L, device=v.device))[None])
        h = self.norm(self.encoder(x, src_key_padding_mask=pad))
        return h, self.value_head(h).squeeze(-1), self.color_head(h)


def _mask(batch: dict, cfg: TrainConfig, gen: torch.Generator) -> tuple[dict, torch.Tensor]:
    sel = (torch.rand(batch["v"].shape, generator=gen) < cfg.mask_prob) & ~batch["pad"]
    masked = dict(batch)
    masked["k"] = batch["k"] & ~sel           # oculta el valor
    masked["c"] = torch.where(sel, torch.full_like(batch["c"], MASK_COLOR), batch["c"])
    return masked, sel


def train(cfg: TrainConfig | None = None) -> dict:
    cfg = cfg or TrainConfig()
    torch.manual_seed(cfg.seed)
    np.random.seed(cfg.seed)
    device = "cuda" if torch.cuda.is_available() else "cpu"
    codec = ColorCodec()
    with connect(read_only=True) as con:
        fichas = load_fichas(con, codec)
    n_colors = len(codec.vocabulary) + 3
    windows = []
    for f in fichas.values():
        ids = np.where(f.colors >= 0, f.colors + 3, UNK_COLOR).astype(np.int64)
        windows += _windows(f, ids, cfg)
    log.info("Quipu2Vec: %d fichas -> %d ventanas, %d colores, device=%s",
             len(fichas), len(windows), n_colors, device)

    model = Quipu2Vec(n_colors, cfg).to(device)
    opt = torch.optim.AdamW(model.parameters(), lr=cfg.lr, weight_decay=cfg.weight_decay)
    steps = cfg.epochs * math.ceil(len(windows) / cfg.batch_size)
    sched = torch.optim.lr_scheduler.OneCycleLR(opt, max_lr=cfg.lr, total_steps=steps)
    gen = torch.Generator().manual_seed(cfg.seed)
    history = []
    t0 = time.perf_counter()
    for epoch in range(cfg.epochs):
        model.train()
        perm = torch.randperm(len(windows), generator=gen).tolist()
        tot = {"loss": 0.0, "value_mae": 0.0, "color_acc": 0.0, "n": 0}
        for b in range(0, len(perm), cfg.batch_size):
            batch = _collate([windows[i] for i in perm[b:b + cfg.batch_size]], cfg.max_len)
            masked, sel = _mask(batch, cfg, gen)
            masked = {k: x.to(device) for k, x in masked.items()}
            target = {k: x.to(device) for k, x in batch.items()}
            sel = sel.to(device)
            _, pv, pc = model(**masked)
            vsel = sel & target["k"]
            lv = nn.functional.smooth_l1_loss(pv[vsel], target["v"][vsel]) if vsel.any() else 0.0
            csel = sel & (target["c"] > UNK_COLOR)
            lc = nn.functional.cross_entropy(pc[csel], target["c"][csel]) if csel.any() else 0.0
            loss = torch.as_tensor(lv, device=device) + lc
            opt.zero_grad()
            loss.backward()
            nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            opt.step()
            sched.step()
            with torch.no_grad():
                tot["loss"] += float(loss)
                tot["value_mae"] += float((pv[vsel] - target["v"][vsel]).abs().mean()) if vsel.any() else 0
                tot["color_acc"] += float((pc[csel].argmax(-1) == target["c"][csel]).float().mean()) \
                    if csel.any() else 0
                tot["n"] += 1
        history.append({k: tot[k] / tot["n"] for k in ("loss", "value_mae", "color_acc")} | {"epoch": epoch})
        if epoch % 10 == 0 or epoch == cfg.epochs - 1:
            log.info("época %d %s", epoch, history[-1])

    emb = _embed(model, fichas, windows, cfg, device)
    return {"model": model, "embeddings": emb, "history": history, "config": cfg,
            "train_seconds": time.perf_counter() - t0, "fichas": fichas}


@torch.no_grad()
def _embed(model, fichas, windows, cfg, device) -> dict[str, np.ndarray]:
    model.eval()
    acc: dict[str, list[np.ndarray]] = {}
    for b in range(0, len(windows), cfg.batch_size):
        items = windows[b:b + cfg.batch_size]
        batch = {k: x.to(device) for k, x in _collate(items, cfg.max_len).items()}
        h, _, _ = model(**batch)
        keep = (~batch["pad"]).float()[..., None]
        pooled = (h * keep).sum(1) / keep.sum(1).clamp(min=1)
        for it, vec in zip(items, pooled.cpu().numpy(), strict=True):
            acc.setdefault(it["ficha_id"], []).append(vec)
    out = {fid: np.mean(v, axis=0) for fid, v in acc.items()}
    return {fid: v / (np.linalg.norm(v) + 1e-9) for fid, v in out.items()}


def _txt(x) -> str:
    return x if isinstance(x, str) else ""


def run(cfg: TrainConfig | None = None) -> dict:
    """Entrena, registra en MLflow, indexa en LanceDB y exporta la galaxia 3D para la web."""
    import lancedb
    import mlflow
    import umap

    res = train(cfg)
    cfg: TrainConfig = res["config"]
    emb, fichas = res["embeddings"], res["fichas"]
    ids = sorted(emb)
    X = np.stack([emb[i] for i in ids])
    ref = emb["QU1001#1"]
    sim = X @ ref
    coords = umap.UMAP(n_components=3, n_neighbors=15, min_dist=0.15, metric="cosine",
                       random_state=cfg.seed).fit_transform(X)

    # LanceDB: índice vectorial consultable (vecinos de cualquier ficha)
    db = lancedb.connect(str(PATHS.data / "lancedb"))
    rows = [{"ficha_id": i, "quipu_id": fichas[i].quipu_id, "okr_id": _txt(fichas[i].okr_id),
             "provenance": _txt(fichas[i].meta.get("provenance")), "vector": emb[i].tolist()} for i in ids]
    db.create_table("quipu2vec", data=rows, mode="overwrite")

    # MLflow: trazabilidad del experimento
    PATHS.data.mkdir(parents=True, exist_ok=True)
    mlflow.set_tracking_uri(f"sqlite:///{(PATHS.data / 'mlflow.db').as_posix()}")
    mlflow.set_experiment("quipu2vec")
    with mlflow.start_run(run_name="quipu2vec"):
        mlflow.log_params(asdict(cfg))
        for h in res["history"]:
            mlflow.log_metrics({k: v for k, v in h.items() if k != "epoch"}, step=h["epoch"])
        mlflow.log_metric("train_seconds", res["train_seconds"])

    results_path = PATHS.artifacts / "results.json"
    status = {}
    if results_path.exists():
        for c in json.loads(results_path.read_text(encoding="utf-8"))["candidates"]:
            status[c["ficha_id"]] = (c["status"], c["score"], c["rank"])
    order = np.argsort(-sim)
    galaxy = {
        "meta": {"model": "Quipu2Vec", "config": asdict(cfg), "final": res["history"][-1],
                 "train_seconds": round(res["train_seconds"], 1),
                 "device": "cuda" if torch.cuda.is_available() else "cpu"},
        "points": [
            {"ficha_id": i, "quipu_id": fichas[i].quipu_id, "okr_id": fichas[i].okr_id,
             "provenance": _txt(fichas[i].meta.get("provenance")) or None,
             "x": float(coords[j, 0]), "y": float(coords[j, 1]), "z": float(coords[j, 2]),
             "sim_ref": float(sim[j]), "n": fichas[i].n,
             "status": status.get(i, ("referencia" if i == "QU1001#1" else "no_evaluable",))[0],
             "score": status.get(i, (None, None))[1], "rank": status.get(i, (None, None, None))[2]}
            for j, i in enumerate(ids)
        ],
        "neighbors_of_reference": [
            {"ficha_id": ids[j], "sim": float(sim[j]), "rank": status.get(ids[j], (None, None, None))[2]}
            for j in order[1:16]
        ],
    }
    PATHS.web_data.mkdir(parents=True, exist_ok=True)
    payload = json.dumps(galaxy, ensure_ascii=False, allow_nan=False)
    (PATHS.web_data / "galaxy.json").write_text(payload, encoding="utf-8")
    (PATHS.artifacts / "quipu2vec.json").write_text(
        json.dumps({k: v for k, v in galaxy.items() if k != "points"}, ensure_ascii=False, indent=1),
        encoding="utf-8")
    return galaxy
