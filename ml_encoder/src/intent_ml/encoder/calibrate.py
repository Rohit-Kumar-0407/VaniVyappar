"""Temperature scaling on DEV only. Run from ml/:
PYTHONPATH=src python3 -m intent_ml.encoder.calibrate"""
import json

import numpy as np
import torch
import torch.nn.functional as F
from transformers import AutoTokenizer

from intent_ml.encoder.train import MODEL_NAME, OUT_DIR, MultiTask, encode, load


def fit_temp(logits: torch.Tensor, y: torch.Tensor) -> float:
    log_t = torch.zeros(1, requires_grad=True)
    opt = torch.optim.LBFGS([log_t], lr=0.1, max_iter=100)

    def closure():
        opt.zero_grad()
        loss = F.cross_entropy(logits / log_t.exp(), y)
        loss.backward()
        return loss

    opt.step(closure)
    return float(log_t.exp())


def ece(probs: np.ndarray, y: np.ndarray, bins: int = 10) -> float:
    conf, pred = probs.max(1), probs.argmax(1)
    edges, total = np.linspace(0, 1, bins + 1), 0.0
    for lo, hi in zip(edges[:-1], edges[1:]):
        m = (conf > lo) & (conf <= hi)
        if m.any():
            total += m.mean() * abs((pred[m] == y[m]).mean() - conf[m].mean())
    return float(total)


def main() -> None:
    tok = AutoTokenizer.from_pretrained(OUT_DIR)
    rows = load("data/processed/dev.jsonl")
    ids, mask, y, tags, _ = encode(tok, rows)
    model = MultiTask(MODEL_NAME)
    model.load_state_dict(torch.load(OUT_DIR / "model.pt", map_location="cpu"))
    model.eval()
    li, lt = [], []
    with torch.no_grad():
        for b in range(0, len(ids), 128):
            a, t = model(ids[b : b + 128], mask[b : b + 128])
            li.append(a)
            lt.append(t)
    li, lt = torch.cat(li), torch.cat(lt)
    keep = tags != -100
    tl, ty = lt[keep], tags[keep]

    t_int, t_tok = fit_temp(li, y), fit_temp(tl, ty)
    for name, lg, yy, T in (("intent", li, y, t_int), ("token", tl, ty, t_tok)):
        before = ece(F.softmax(lg, -1).numpy(), yy.numpy())
        after = ece(F.softmax(lg / T, -1).numpy(), yy.numpy())
        print(f"{name}: T={T:.3f} ECE before={before:.4f} after={after:.4f}")

    p = F.softmax(li / t_int, -1)
    conf, pred = p.max(1).values, p.argmax(1)
    ok = (pred == y).numpy()
    c = conf.numpy()

    def first(target: float, default: float) -> float:
        for tau in np.arange(0.50, 1.0, 0.01):
            m = c >= tau
            if m.sum() >= 30 and ok[m].mean() >= target:
                return round(float(tau), 2)
        return default

    th = {"TAU_HIGH": first(0.98, 0.90), "TAU_LOW": first(0.90, 0.60), "MARGIN": 0.15,
          "temperature_intent": t_int, "temperature_token": t_tok}
    (OUT_DIR / "thresholds.json").write_text(json.dumps(th, indent=2))
    print(th)


if __name__ == "__main__":
    main()