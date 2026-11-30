"""Raw extraction response contracts shared with downstream integrations."""

from typing import Protocol, runtime_checkable

from pydantic import BaseModel, ConfigDict, Field, model_validator

from intent_ml.labels import EDIT_ACTION_VALUES, INTENTS, LANGUAGES, SPAN_LABELS


class _ContractModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class RawSpan(_ContractModel):
    label: str
    text: str
    start: int = Field(ge=0)
    end: int = Field(gt=0)
    confidence: float = Field(ge=0.0, le=1.0, allow_inf_nan=False)
    subtype: str | None = None

    @model_validator(mode="after")
    def validate_span(self) -> "RawSpan":
        if self.label not in SPAN_LABELS:
            raise ValueError(f"Unknown span label: {self.label}")
        if self.label == "EDIT_ACTION":
            if self.subtype not in EDIT_ACTION_VALUES:
                raise ValueError("EDIT_ACTION spans require a valid subtype")
        elif self.subtype is not None:
            raise ValueError("Only EDIT_ACTION spans may have a subtype")
        if self.end <= self.start:
            raise ValueError("Span end must be greater than start")
        if len(self.text) != self.end - self.start:
            raise ValueError("Span text length must match its character offsets")
        return self


class RawClause(_ContractModel):
    intent: str
    intent_confidence: float = Field(ge=0.0, le=1.0, allow_inf_nan=False)
    start: int = Field(ge=0)
    end: int = Field(gt=0)
    spans: list[RawSpan]

    @model_validator(mode="after")
    def validate_clause(self) -> "RawClause":
        if self.intent not in INTENTS:
            raise ValueError(f"Unknown clause intent: {self.intent}")
        if self.end <= self.start:
            raise ValueError("Clause end must be greater than start")
        if any(span.start < self.start or span.end > self.end for span in self.spans):
            raise ValueError("Spans must be contained within their clause")
        return self


class RawParse(_ContractModel):
    text: str
    language: str
    clauses: list[RawClause]
    model_version: str

    @model_validator(mode="after")
    def validate_parse(self) -> "RawParse":
        if self.language not in LANGUAGES:
            raise ValueError(f"Unsupported language: {self.language}")
        if not self.model_version:
            raise ValueError("Model version must not be empty")
        for clause in self.clauses:
            if clause.end > len(self.text):
                raise ValueError("Clause offsets must be within the source text")
            for span in clause.spans:
                if span.end > len(self.text):
                    raise ValueError("Span offsets must be within the source text")
                if self.text[span.start : span.end] != span.text:
                    raise ValueError("Span text must exactly match the source text")
        return self


@runtime_checkable
class RawTagger(Protocol):
    """Interface for a text-only raw clause/span tagger."""

    def tag(self, text: str, language: str) -> RawParse:
        """Return clause intents and raw spans without normalization."""
