"""Multi-task encoder: clause intent + BIO span tagging (EDIT_ACTION subtype folded into the tag).
Run from ml/:  PYTHONPATH=src python3 -m intent_ml.encoder.train
Env: ENCODER_NAME, EPOCHS (default 3), MAX_TRAIN (limit clauses, for smoke tests), OUT_DIR."""
import json
import os
import random
from pathlib import Path

import numpy as np
import torch
from torch import nn
from transformers import AutoModel, AutoTokenizer, get_linear_schedule_with_warmup

from intent_ml.labels import EDIT_ACTION_VALUES, INTENTS, SPAN_LABELS

MODEL_NAME = os.environ.get("ENCODER_NAME", "distilbert-base-multilingual-cased")
EPOCHS = int(os.environ.get("EPOCHS", "3"))
MAX_TRAIN = int(os.environ.get("MAX_TRAIN", "0"))
OUT_DIR = Path(os.environ.get("OUT_DIR", "artifacts/v1/pt"))
MAX_LEN, BATCH, LR, SEED = 64, 32, 5e-5, 13

SPAN_TAGS = [s for s in SPAN_LABELS if s != "EDIT_ACTION"] + [
    f"EDIT_ACTION/{v}" for v in EDIT_ACTION_VALUES
]
TAGS = ["O"] + [f"{p}-{t}" for t in SPAN_TAGS for p in ("B", "I")]
TAG2ID = {t: i for i, t in enumerate(TAGS)}

Row = tuple[str, int, list[tuple[int, int, str]]]


def load(path: str) -> list[Row]:
    rows: list[Row] = []
    with open(path, encoding="utf-8") as f:
        for line in f:
            rec = json.loads(line)
            for c in rec["clauses"]:
                text = rec["text"][c["start"] : c["end"]]
                spans = []
                for s in c["spans"]:
                    lab = s["label"]
                    if lab == "EDIT_ACTION":
                        lab = f"EDIT_ACTION/{s['subtype']}"
                    spans.append((s["start"] - c["start"], s["end"] - c["start"], lab))
                rows.append((text, INTENTS.index(c["intent"]), spans))
    return rows


def encode(tok, rows: list[Row]):
    enc = tok(
        [r[0] for r in rows],
        truncation=True,
        max_length=MAX_LEN,
        padding="max_length",
        return_offsets_mapping=True,
    )
    tags = []
    for i, (_, _, spans) in enumerate(rows):
        lab, prev = [], None
        for s, e in enc["offset_mapping"][i]:
            if s == e:
                lab.append(-100)
                continue
            k = next((j for j, sp in enumerate(spans) if sp[0] <= s < sp[1]), None)
            if k is None:
                lab.append(TAG2ID["O"])
                prev = None
            else:
                lab.append(TAG2ID[("I-" if k == prev else "B-") + spans[k][2]])
                prev = k
        tags.append(lab)
    return (
        torch.tensor(enc["input_ids"]),
        torch.tensor(enc["attention_mask"]),
        torch.tensor([r[1] for r in rows]),
        torch.tensor(tags),
        enc["offset_mapping"],
    )


class MultiTask(nn.Module):
    def __init__(self, name: str):
        super().__init__()
        self.enc = AutoModel.from_pretrained(name)
        h = self.enc.config.hidden_size
        self.drop = nn.Dropout(0.1)
        self.intent = nn.Linear(h, len(INTENTS))
        self.tok = nn.Linear(h, len(TAGS))

    def forward(self, ids, mask):
        x = self.enc(input_ids=ids, attention_mask=mask).last_hidden_state
        x = self.drop(x)
        return self.intent(x[:, 0]), self.tok(x)


def decode(tag_ids, offsets):
    spans, cur = [], None
    for t, (s, e) in zip(tag_ids, offsets):
        if s == e:
            continue
        tag = TAGS[t]
        if tag == "O":
            if cur:
                spans.append(tuple(cur))
            cur = None
            continue
        pre, lab = tag.split("-", 1)
        if pre == "B" or cur is None or cur[2] != lab:
            if cur:
                spans.append(tuple(cur))
            cur = [s, e, lab]
        else:
            cur[1] = e
    if cur:
        spans.append(tuple(cur))
    return set(spans)


@torch.no_grad()
def evaluate(model, data, rows, device):
    ids, mask, y, _, offs = data
    model.eval()
    preds_i, tp, fp, fn = [], 0, 0, 0
    for b in range(0, len(ids), 128):
        li, lt = model(ids[b : b + 128].to(device), mask[b : b + 128].to(device))
        preds_i += li.argmax(-1).cpu().tolist()
        tt = lt.argmax(-1).cpu().tolist()
        for j, tg in enumerate(tt):
            pred = decode(tg, offs[b + j])
            gold = {tuple(s) for s in rows[b + j][2]}
            tp += len(pred & gold)
            fp += len(pred - gold)
            fn += len(gold - pred)
    acc = float(np.mean(np.array(preds_i) == y.numpy()))
    p, r = tp / max(tp + fp, 1), tp / max(tp + fn, 1)
    f1 = 2 * p * r / max(p + r, 1e-9)
    per = {}
    for k, name in enumerate(INTENTS):
        m = y.numpy() == k
        per[name] = round(float(np.mean(np.array(preds_i)[m] == k)), 3) if m.any() else None
    return acc, f1, per


def main() -> None:
    random.seed(SEED)
    np.random.seed(SEED)
    torch.manual_seed(SEED)
    device = "mps" if torch.backends.mps.is_available() else "cpu"
    print("device:", device, "| model:", MODEL_NAME)

    tok = AutoTokenizer.from_pretrained(MODEL_NAME)
    tr_rows, dv_rows = load("data/processed/train.jsonl"), load("data/processed/dev.jsonl")
    if MAX_TRAIN:
        random.shuffle(tr_rows)
        tr_rows = tr_rows[:MAX_TRAIN]
    tr, dv = encode(tok, tr_rows), encode(tok, dv_rows)
    print(f"train clauses={len(tr_rows)} dev clauses={len(dv_rows)}")

    model = MultiTask(MODEL_NAME).to(device)
    opt = torch.optim.AdamW(model.parameters(), lr=LR, weight_decay=0.01)
    steps = EPOCHS * ((len(tr_rows) + BATCH - 1) // BATCH)
    sched = get_linear_schedule_with_warmup(opt, int(0.06 * steps), steps)
    ce_i, ce_t = nn.CrossEntropyLoss(), nn.CrossEntropyLoss(ignore_index=-100)

    best = -1.0
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for ep in range(EPOCHS):
        model.train()
        perm = torch.randperm(len(tr_rows))
        for n, b in enumerate(range(0, len(perm), BATCH)):
            ix = perm[b : b + BATCH]
            li, lt = model(tr[0][ix].to(device), tr[1][ix].to(device))
            loss = ce_i(li, tr[2][ix].to(device)) + ce_t(
                lt.view(-1, len(TAGS)), tr[3][ix].to(device).view(-1)
            )
            loss.backward()
            nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            opt.step()
            sched.step()
            opt.zero_grad()
            if n % 50 == 0:
                print(f"ep{ep} step{n} loss={loss.item():.4f}", flush=True)
        acc, f1, per = evaluate(model, dv, dv_rows, device)
        print(f"== epoch {ep}: DEV intent_acc={acc:.4f} span_f1={f1:.4f}\n   per-intent recall={per}")
        if acc + f1 > best:
            best = acc + f1
            torch.save(model.state_dict(), OUT_DIR / "model.pt")
            tok.save_pretrained(OUT_DIR)
            (OUT_DIR / "config.json").write_text(
                json.dumps({"model_name": MODEL_NAME, "tags": TAGS, "intents": list(INTENTS),
                            "max_len": MAX_LEN, "dev_intent_acc": acc, "dev_span_f1": f1})
            )
            print("   saved best")


def diagnose() -> None:
    from collections import Counter, defaultdict

    tok = AutoTokenizer.from_pretrained(OUT_DIR)
    rows = load("data/processed/dev.jsonl")
    data = encode(tok, rows)
    model = MultiTask(MODEL_NAME)
    model.load_state_dict(torch.load(OUT_DIR / "model.pt", map_location="cpu"))
    model.eval()
    ids, mask, y, _, offs = data
    per = defaultdict(lambda: [0, 0, 0])
    miss: Counter = Counter()
    with torch.no_grad():
        for b in range(0, len(ids), 128):
            li, lt = model(ids[b : b + 128], mask[b : b + 128])
            pi, tt = li.argmax(-1).tolist(), lt.argmax(-1).tolist()
            for j, tg in enumerate(tt):
                r = rows[b + j]
                pred = decode(tg, offs[b + j])
                gold = {tuple(s) for s in r[2]}
                for s in pred & gold:
                    per[s[2].split("/")[0]][0] += 1
                for s in pred - gold:
                    per[s[2].split("/")[0]][1] += 1
                for s in gold - pred:
                    per[s[2].split("/")[0]][2] += 1
                if pi[j] != r[1]:
                    miss[(INTENTS[r[1]], INTENTS[pi[j]], r[0][:60])] += 1
    for k, (tp, fp, fn) in sorted(per.items()):
        p = tp / max(tp + fp, 1)
        r_ = tp / max(tp + fn, 1)
        print(f"{k:14s} P={p:.3f} R={r_:.3f} F1={2 * p * r_ / max(p + r_, 1e-9):.3f}")
    print("intent misses (gold, predicted, text):")
    for (g, p, t), n in miss.most_common(12):
        print(n, g, p, t)


if __name__ == "__main__":
    import sys

    if "diagnose" in sys.argv:
        diagnose()
    else:
        main() 