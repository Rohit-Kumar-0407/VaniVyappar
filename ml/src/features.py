"""Deterministic char n-gram features shared by training and the ONNX runtime.

The feature contract is explicit (vocabulary + idf + L2 norm), so the backend
needs only numpy and onnxruntime at inference time. No sklearn is required to
serve the artifact.
"""

from __future__ import annotations

import json
import re
from collections import Counter
from collections.abc import Iterable
from itertools import pairwise
from pathlib import Path

import numpy as np

TOKEN_RE = re.compile(r"\w+", re.UNICODE)


def crf_features(tokens: list[str]) -> list[dict[str, str]]:
    """python-crfsuite feature dicts shared by training and inference."""
    return [
        {
            "w": token.lower(),
            "shape": "".join(
                "D" if c.isdigit() else "A" if c.isalpha() else "-" for c in token
            ),
            "suffix3": token[-3:].lower(),
            "prefix3": token[:3].lower(),
            "prev": tokens[i - 1].lower() if i else "BOS",
            "next": tokens[i + 1].lower() if i + 1 < len(tokens) else "EOS",
            "pos": "first" if i == 0 else "last" if i == len(tokens) - 1 else "mid",
        }
        for i, token in enumerate(tokens)
    ]


def slot_feature_text(tokens: list[str], index: int) -> str:
    """Context string for one token, shared by training and inference.

    The tagger sees neighbouring words and token shape, not the tenant's
    product/customer catalog. Generic cues ('ko', 'ka', 'stock', digits,
    'subah') generalize to unseen names.
    """

    def word(i: int) -> str:
        return tokens[i].lower() if 0 <= i < len(tokens) else "BOS" if i < 0 else "EOS"

    token = word(index)
    shape = "D" if token.isdigit() else "A" if token.isalpha() else "-"
    position = "first" if index == 0 else "last" if index == len(tokens) - 1 else "mid"
    return (
        f"{word(index - 2)} | {word(index - 1)} | {token} | "
        f"{word(index + 1)} | {word(index + 2)} | {position} | {shape}"
    )


class CharNGramFeatures:
    """Character n-gram TF-IDF with a fixed, saved vocabulary."""

    def __init__(self, ngram_min: int = 2, ngram_max: int = 5, max_features: int = 30000):
        self.ngram_min = ngram_min
        self.ngram_max = ngram_max
        self.max_features = max_features
        self.vocab: dict[str, int] = {}
        self.idf: np.ndarray = np.array([], dtype=np.float32)

    def grams(self, text: str) -> Iterable[str]:
        value = text.lower()
        for size in range(self.ngram_min, self.ngram_max + 1):
            for i in range(len(value) - size + 1):
                yield value[i:i + size]
        tokens = TOKEN_RE.findall(value)
        for token in tokens:
            yield f"w:{token}"
        for left, right in pairwise(tokens):
            yield f"b:{left}|{right}"

    def fit(self, texts: list[str]) -> CharNGramFeatures:
        docs = len(texts)
        df: Counter[str] = Counter()
        for text in texts:
            df.update(set(self.grams(text)))
        chosen = [gram for gram, _ in df.most_common(self.max_features)]
        self.vocab = {gram: i for i, gram in enumerate(chosen)}
        self.idf = np.asarray(
            [np.log((1 + docs) / (1 + df[g])) + 1.0 for g in chosen],
            dtype=np.float32,
        )
        return self

    def _values(self, text: str) -> tuple[list[int], list[float]]:
        counts: Counter[str] = Counter()
        for gram in self.grams(text):
            idx = self.vocab.get(gram)
            if idx is not None:
                counts[gram] += 1
        indexes = [self.vocab[g] for g in counts]
        values = [count * float(self.idf[self.vocab[g]])
                  for g, count in counts.items()]
        return indexes, values

    def rows(self, texts: list[str]) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
        """CSR components for sparse training."""
        indices: list[int] = []
        values: list[float] = []
        indptr = [0]
        for text in texts:
            cols, vals = self._values(text)
            norm = float(np.linalg.norm(vals)) or 1.0
            indices.extend(cols)
            values.extend(v / norm for v in vals)
            indptr.append(len(indices))
        return (
            np.asarray(values, dtype=np.float32),
            np.asarray(indices, dtype=np.int32),
            np.asarray(indptr, dtype=np.int32),
        )

    def dense(self, texts: list[str]) -> np.ndarray:
        """Dense matrix for ONNX inference."""
        out = np.zeros((len(texts), len(self.vocab)), dtype=np.float32)
        for row, text in enumerate(texts):
            cols, vals = self._values(text)
            if cols:
                norm = float(np.linalg.norm(vals)) or 1.0
                out[row, cols] = np.asarray(vals, dtype=np.float32) / norm
        return out

    def save(self, directory: str | Path) -> None:
        directory = Path(directory)
        directory.mkdir(parents=True, exist_ok=True)
        (directory / "vocab.json").write_text(
            json.dumps(self.vocab, ensure_ascii=False), encoding="utf-8"
        )
        np.save(directory / "idf.npy", self.idf)

    def load(self, directory: str | Path) -> CharNGramFeatures:
        directory = Path(directory)
        self.vocab = json.loads((directory / "vocab.json").read_text(encoding="utf-8"))
        self.idf = np.load(directory / "idf.npy").astype(np.float32)
        return self
