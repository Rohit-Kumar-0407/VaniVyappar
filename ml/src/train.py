"""Train the local intent parser and export an ONNX int8 artifact.

Baseline: explicit char n-gram TF-IDF features + logistic-regression intent
classifier, plus a per-token emission model with a trained linear-chain CRF
decoder for BIO slot tagging. Features and weights are exported as small ONNX
graphs; the runtime needs only numpy + onnxruntime and no tenant data.

The golden set is never loaded by this module. The artifact learns span
patterns, not product/customer names.

Run: python -m src.train
"""

from __future__ import annotations

import json
import re
import time
from pathlib import Path
from typing import Any

import numpy as np
import onnx
import onnxruntime
from onnx import TensorProto, helper, numpy_helper
from onnxruntime.quantization import QuantType, quantize_dynamic
from scipy.sparse import csr_matrix
from sklearn.linear_model import LogisticRegression

from src.features import CharNGramFeatures, crf_features

ROOT = Path(__file__).resolve().parents[1]
DATA_DIR = ROOT / "data" / "generated"
ARTIFACT_DIR = ROOT / "artifacts" / "v1"
TOKEN_RE = re.compile(r"\w+", re.UNICODE)
SLOT_LABELS = (
    "O",
    "B-PRODUCT", "I-PRODUCT",
    "B-CUSTOMER", "I-CUSTOMER",
    "B-QTY", "I-QTY",
    "B-UNIT", "I-UNIT",
    "B-DATE_EXPR", "I-DATE_EXPR",
    "B-TIME_EXPR", "I-TIME_EXPR",
    "B-ORDER_REF", "I-ORDER_REF",
    "B-EDIT_ACTION", "I-EDIT_ACTION",
    "B-STATUS_FILTER", "I-STATUS_FILTER",
    "B-LOW_FLAG", "I-LOW_FLAG",
)


def load_split(name: str) -> list[dict[str, Any]]:
    with (DATA_DIR / f"{name}.jsonl").open(encoding="utf-8") as fh:
        return [json.loads(line) for line in fh]


def bio_of(clause: dict[str, Any], tokens: list[re.Match[str]]) -> list[str]:
    tags = ["O"] * len(tokens)
    for span in clause["spans"]:
        label = span["label"]
        indexes = [
            i for i, m in enumerate(tokens)
            if m.start() >= span["start"] and m.end() <= span["end"]
        ]
        for n, i in enumerate(indexes):
            tags[i] = f"B-{label}" if n == 0 else f"I-{label}"
    return tags


def flatten(
    rows: list[dict[str, Any]],
) -> tuple[list[str], list[str], list[list[str]], list[list[str]]]:
    texts: list[str] = []
    intents: list[str] = []
    token_lists: list[list[str]] = []
    tag_lists: list[list[str]] = []
    for row in rows:
        for clause in row["clauses"]:
            if "+" in clause["intent"]:
                continue
            matches = list(TOKEN_RE.finditer(clause["text"]))
            if not matches:
                continue
            texts.append(clause["text"])
            intents.append(clause["intent"])
            token_lists.append([m.group(0) for m in matches])
            tag_lists.append(bio_of(clause, matches))
    return texts, intents, token_lists, tag_lists


def train_crf(
    token_lists: list[list[str]], tag_lists: list[list[str]], artifact: Path,
) -> str:
    """Train the slot CRF and export its weights for a dependency-free decoder."""
    labels = sorted({tag for seq in tag_lists for tag in seq})
    transitions: dict[str, float] = {}
    state_features: dict[str, dict[str, float]] = {}
    try:
        import sklearn_crfsuite  # type: ignore[import-not-found]

        crf = sklearn_crfsuite.CRF(
            algorithm="LBFGS", c1=0.1, c2=0.1, max_iterations=100,
            all_possible_transitions=True,
        )
        crf.fit([crf_features(t) for t in token_lists], tag_lists)
        info = crf.tagger_.info()
        transitions = {
            f"{a}->{b}": float(v) for (a, b), v in info.transitions.items()
        }
        for (attr, label), weight in info.state_features.items():
            state_features.setdefault(attr, {})[label] = float(weight)
        method = "sklearn-crfsuite"
    except (ImportError, ModuleNotFoundError):
        counts: dict[tuple[str, str], int] = {}
        for tags in tag_lists:
            prev = "__START__"
            for tag in [*tags, "__END__"]:
                counts[(prev, tag)] = counts.get((prev, tag), 0) + 1
                prev = tag
        transitions = {
            f"{a}->{b}": float(np.log(count + 1))
            for (a, b), count in counts.items()
        }
        method = "smoothed-bigram-viterbi"
    (artifact / "crf.json").write_text(
        json.dumps({
            "method": method,
            "labels": labels,
            "transitions": transitions,
            "state_features": state_features,
        }, indent=2),
        encoding="utf-8",
    )
    return method


def _linear_onnx(
    name: str, coef: np.ndarray, intercept: np.ndarray,
) -> onnx.ModelProto:
    classes, features = coef.shape
    graph = helper.make_graph(
        [
            helper.make_node("MatMul", ["features", "W"], ["linear"]),
            helper.make_node("Add", ["linear", "b"], ["logits"]),
        ],
        name,
        [helper.make_tensor_value_info(
            "features", TensorProto.FLOAT, [None, features],
        )],
        [helper.make_tensor_value_info(
            "logits", TensorProto.FLOAT, [None, classes],
        )],
        [
            numpy_helper.from_array(coef.T.astype(np.float32), "W"),
            numpy_helper.from_array(intercept.astype(np.float32), "b"),
        ],
    )
    model = helper.make_model(
        graph, opset_imports=[helper.make_opsetid("", 17)],
        producer_name="vanivyappar-local-intent-parser",
    )
    onnx.checker.check_model(model)
    return model


def _fit_export(
    name: str, texts: list[str], labels: list[int], class_count: int,
    artifact: Path, vocab_size: int,
) -> tuple[CharNGramFeatures, float]:
    features = CharNGramFeatures(max_features=vocab_size).fit(texts)
    data, indices, indptr = features.rows(texts)
    matrix = csr_matrix((data, indices, indptr), shape=(len(texts), len(features.vocab)))
    clf = LogisticRegression(
        max_iter=1200, C=8.0, class_weight="balanced", solver="lbfgs",
    ).fit(matrix, np.asarray(labels, dtype=np.int64))
    features.save(artifact / f"{name}_features")
    raw = artifact / f"_{name}.raw.onnx"
    onnx.save(_linear_onnx(name, clf.coef_, clf.intercept_), str(raw))
    target = artifact / ("model.int8.onnx" if name == "intent" else "slots.int8.onnx")
    try:
        quantize_dynamic(str(raw), str(target), weight_type=QuantType.QInt8)
        quantized = True
    except Exception as exc:  # noqa: BLE001  # pragma: no cover - ONNX opset varies
        print(f"  {name}: dynamic int8 failed ({exc}); storing fp32 weights")
        target.write_bytes(raw.read_bytes())
        quantized = False
    raw.unlink()
    print(f"  {name}: vocab={len(features.vocab)} classes={class_count} int8={quantized}")
    return features, 1.0 if quantized else 0.0


def train_baseline(artifact: Path) -> dict[str, Any]:
    train = load_split("train")
    dev = load_split("dev")
    texts, intents, token_lists, tag_lists = flatten(train)
    dev_texts, dev_intents, _dt, _dg = flatten(dev)

    intent_labels = sorted(set(intents))
    intent_y = [intent_labels.index(i) for i in intents]
    token_texts = [tok for seq in token_lists for tok in seq]
    slot_labels = sorted({tag for seq in tag_lists for tag in seq})
    token_y = [slot_labels.index(t) for seq in tag_lists for t in seq]

    started = time.perf_counter()
    _intent_features, intent_q = _fit_export(
        "intent", texts, intent_y, len(intent_labels), artifact, 50000,
    )
    _slot_features, slot_q = _fit_export(
        "slot", token_texts, token_y, len(slot_labels), artifact, 30000,
    )
    crf_method = train_crf(token_lists, tag_lists, artifact)
    print(f"  fitted in {time.perf_counter() - started:.1f}s")

    (artifact / "labels.json").write_text(json.dumps({
        "intents": intent_labels,
        "slots": slot_labels,
        "crf": crf_method,
    }, indent=2), encoding="utf-8")

    # Quick linear-model dev accuracy (the full ONNX evaluation is in eval.py).
    features = CharNGramFeatures(max_features=30000).load(artifact / "intent_features")
    matrix_texts = dev_texts
    data, indices, indptr = features.rows(matrix_texts)
    dense = np.zeros((len(matrix_texts), len(features.vocab)), dtype=np.float32)
    for row in range(len(matrix_texts)):
        start, end = indptr[row], indptr[row + 1]
        cols, vals = indices[start:end], data[start:end]
        norm = float(np.linalg.norm(vals)) or 1.0
        dense[row, cols] = vals / norm
    session = onnxruntime.InferenceSession(str(artifact / "model.int8.onnx"))
    logits = session.run(None, {"features": dense})[0]
    pred = np.asarray(logits).argmax(axis=1)
    accuracy = float(np.mean(pred == np.asarray([
        intent_labels.index(i) for i in dev_intents
    ])))
    return {
        "approach": "char-ngram-tfidf-logreg + crf-viterbi",
        "intent_accuracy_dev": round(accuracy, 4),
        "intent_quantized": bool(intent_q),
        "slot_quantized": bool(slot_q),
        "crf_method": crf_method,
        "train_examples": len(texts),
        "dev_examples": len(dev_texts),
    }


def main() -> None:
    ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)
    metrics = train_baseline(ARTIFACT_DIR)
    files = [p for p in ARTIFACT_DIR.rglob("*") if p.is_file()]
    size_mb = round(sum(p.stat().st_size for p in files) / 1024 / 1024, 2)
    meta = {
        "version": "v1",
        "generated_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "tenant_agnostic": True,
        "golden_used": False,
        "artifact_size_mb": size_mb,
        "within_size_budget": size_mb <= 300,
        **metrics,
    }
    (ARTIFACT_DIR / "meta.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
    print(json.dumps(meta, indent=2))


if __name__ == "__main__":
    main()
