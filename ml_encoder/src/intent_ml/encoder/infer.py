"""ModelIntentParser (PyTorch v0). Returns the RawParse contract.
Env: INTENT_MODEL_DIR (folder with model.pt, config.json, thresholds.json, tokenizer files)."""
import json
import os
import re
from pathlib import Path

import torch
import torch.nn.functional as F
from transformers import AutoTokenizer

from intent_ml.contract import RawClause, RawParse, RawSpan
from intent_ml.encoder.train import MultiTask

_SPLIT = re.compile(
    r"(?<=[.?!।])\s+|\s+(?=(?:then|phir|fir|uske baad|after that|afterwards|फिर|उसके बाद|इसके बाद)\b)",
    re.IGNORECASE,
)


def segment(text: str) -> list[tuple[int, int]]:
    out, pos = [], 0
    pieces = _SPLIT.split(text)
    for piece in pieces:
        if not piece:
            continue
        s = text.find(piece, pos)
        if s < 0:
            continue
        pos = s + len(piece)
        lead = len(piece) - len(piece.lstrip())
        piece = piece.strip()
        if piece:
            out.append((s + lead, s + lead + len(piece)))
    return out


class ModelIntentParser:
    def __init__(self, model_dir: str | None = None) -> None:
        d = Path(model_dir or os.environ.get("INTENT_MODEL_DIR", ""))
        need = ["model.pt", "config.json", "thresholds.json"]
        if not d.is_dir() or any(not (d / n).exists() for n in need):
            raise RuntimeError(
                f"INTENT_MODEL_DIR must point to a folder containing {need}. Got: '{d}'"
            )
        cfg = json.loads((d / "config.json").read_text())
        th = json.loads((d / "thresholds.json").read_text())
        self.tags: list[str] = cfg["tags"]
        self.intents: list[str] = cfg["intents"]
        self.max_len: int = cfg["max_len"]
        self.t_int = float(th["temperature_intent"])
        self.t_tok = float(th["temperature_token"])
        self.thresholds = th
        self.version = f"{cfg['model_name']}@v1"
        self.tok = AutoTokenizer.from_pretrained(d)
        self.model = MultiTask(cfg["model_name"])
        self.model.load_state_dict(torch.load(d / "model.pt", map_location="cpu"))
        self.model.eval()

    def parse_raw(self, text: str, language: str = "mixed") -> RawParse:
        segs = segment(text)
        if not segs:
            return RawParse(text=text, language=language, clauses=[], model_version=self.version)
        parts = [text[s:e] for s, e in segs]
        enc = self.tok(parts, truncation=True, max_length=self.max_len, padding=True,
                       return_offsets_mapping=True, return_tensors="pt")
        offs = enc.pop("offset_mapping").tolist()
        with torch.no_grad():
            li, lt = self.model(enc["input_ids"], enc["attention_mask"])
        pi = F.softmax(li / self.t_int, -1)
        pt = F.softmax(lt / self.t_tok, -1)
        clauses = []
        for k, (cs, ce) in enumerate(segs):
            conf, idx = pi[k].max(0)
            spans = self._spans(text, cs, offs[k], pt[k])
            clauses.append(RawClause(intent=self.intents[int(idx)], intent_confidence=float(conf),
                                     start=cs, end=ce, spans=spans))
        return RawParse(text=text, language=language, clauses=clauses, model_version=self.version)

    def _spans(self, text, cs, offsets, probs):
        ids = probs.argmax(-1).tolist()
        spans, cur = [], None

        def flush():
            if cur is None:
                return
            s, e, lab, ps = cur
            label, _, sub = lab.partition("/")
            spans.append(RawSpan(label=label, text=text[cs + s : cs + e], start=cs + s, end=cs + e,
                                 confidence=float(sum(ps) / len(ps)), subtype=sub or None))

        for t, (s, e) in enumerate(offsets):
            if s == e:
                continue
            tag = self.tags[ids[t]]
            if tag == "O":
                flush()
                cur = None
                continue
            pre, lab = tag.split("-", 1)
            p = float(probs[t, ids[t]])
            if pre == "B" or cur is None or cur[2] != lab:
                flush()
                cur = [s, e, lab, [p]]
            else:
                cur[1] = e
                cur[3].append(p)
        flush()
        return spans

    # alias for the RawTagger protocol
    def tag(self, text: str, language: str) -> RawParse:
        return self.parse_raw(text, language)