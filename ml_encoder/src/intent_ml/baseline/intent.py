"""Linear intent classifier over character TF-IDF n-grams."""

from __future__ import annotations

from pathlib import Path

import joblib  # type: ignore[import-untyped]
from sklearn.feature_extraction.text import TfidfVectorizer  # type: ignore[import-untyped]
from sklearn.linear_model import LogisticRegression  # type: ignore[import-untyped]


class CharTfidfIntentClassifier:
    """Logistic regression over Unicode character TF-IDF features."""

    def __init__(self, random_state: int = 1729) -> None:
        self.random_state = random_state
        self.vectorizer = TfidfVectorizer(
            analyzer="char",
            ngram_range=(1, 5),
            lowercase=True,
            sublinear_tf=True,
        )
        self.classifier = LogisticRegression(
            C=1.0,
            max_iter=1000,
            random_state=random_state,
            solver="lbfgs",
        )
        self._is_fitted = False

    def fit(self, examples: list[tuple[str, str]]) -> None:
        if not examples:
            raise ValueError("Cannot fit intent classifier without examples")
        texts, labels = zip(*examples, strict=True)
        matrix = self.vectorizer.fit_transform(texts)
        self.classifier.fit(matrix, labels)
        self._is_fitted = True

    def predict(self, text: str) -> str:
        if not self._is_fitted:
            raise RuntimeError("Intent classifier has not been fitted")
        matrix = self.vectorizer.transform([text])
        return str(self.classifier.predict(matrix)[0])

    def save(self, path: Path) -> None:
        if not self._is_fitted:
            raise RuntimeError("Intent classifier has not been fitted")
        joblib.dump(
            {
                "random_state": self.random_state,
                "vectorizer": self.vectorizer,
                "classifier": self.classifier,
            },
            path,
        )

    @classmethod
    def load(cls, path: Path) -> CharTfidfIntentClassifier:
        payload = joblib.load(path)
        model = cls(int(payload["random_state"]))
        model.vectorizer = payload["vectorizer"]
        model.classifier = payload["classifier"]
        model._is_fitted = True
        return model
