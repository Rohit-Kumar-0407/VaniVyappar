"""Character-aware token features shared by the baseline span model."""

from __future__ import annotations

import re

_TOKEN = re.compile(r"\w+|[^\w\s]", re.UNICODE)


def token_offsets(text: str) -> list[tuple[int, int]]:
    return [(match.start(), match.end()) for match in _TOKEN.finditer(text)]


def _token_features(token: str) -> dict[str, float]:
    lowered = token.casefold()
    padded = f"<{lowered}>"
    features: dict[str, float] = {
        "bias": 1.0,
        f"word={lowered}": 1.0,
        f"shape={_shape(token)}": 1.0,
        f"length={min(len(token), 20)}": 1.0,
    }
    for size in range(1, 5):
        if len(lowered) >= size:
            features[f"prefix{size}={lowered[:size]}"] = 1.0
            features[f"suffix{size}={lowered[-size:]}"] = 1.0
        for start in range(max(0, len(padded) - size + 1)):
            features[f"char{size}={padded[start:start + size]}"] = 1.0
    if token.isdigit():
        features["is_digit"] = 1.0
    if token.isupper():
        features["is_upper"] = 1.0
    if token.istitle():
        features["is_title"] = 1.0
    if any("\u0900" <= char <= "\u097f" for char in token):
        features["has_devanagari"] = 1.0
    return features


def _shape(token: str) -> str:
    chars: list[str] = []
    for char in token:
        if char.isdigit():
            shape = "0"
        elif char.isupper():
            shape = "A"
        elif char.islower():
            shape = "a"
        else:
            shape = char
        if not chars or chars[-1] != shape:
            chars.append(shape)
    return "".join(chars[:12])


def sequence_features(text: str) -> list[dict[str, float]]:
    """Create sparse CRF features while preserving whitespace tokenization."""
    tokens = [text[start:end] for start, end in token_offsets(text)]
    output: list[dict[str, float]] = []
    for index, token in enumerate(tokens):
        current = _token_features(token)
        if index:
            previous = _token_features(tokens[index - 1])
            current.update({f"-1:{key}": value for key, value in previous.items()})
        else:
            current["BOS"] = 1.0
        if index + 1 < len(tokens):
            following = _token_features(tokens[index + 1])
            current.update({f"+1:{key}": value for key, value in following.items()})
        else:
            current["EOS"] = 1.0
        output.append(current)
    return output
