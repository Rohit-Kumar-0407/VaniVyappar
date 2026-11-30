"""Parse inline annotation markup into exact source text and character spans."""

from dataclasses import dataclass

from intent_ml.labels import EDIT_ACTION_VALUES, SPAN_LABELS


class MarkupError(ValueError):
    """Raised when an annotated utterance contains invalid span markup."""


@dataclass(frozen=True)
class MarkupSpan:
    label: str
    text: str
    start: int
    end: int
    subtype: str | None = None


@dataclass(frozen=True)
class ParsedMarkup:
    text: str
    spans: tuple[MarkupSpan, ...]


def _parse_header(header: str) -> tuple[str, str | None]:
    label, separator, subtype = header.partition("/")
    if label not in SPAN_LABELS:
        raise MarkupError(f"Unknown span label: {label or '<empty>'}")
    if label == "EDIT_ACTION":
        if not separator or subtype not in EDIT_ACTION_VALUES:
            raise MarkupError("EDIT_ACTION markup requires a valid subtype")
        return label, subtype
    if separator:
        raise MarkupError(f"Subtype is only allowed for EDIT_ACTION, not {label}")
    return label, None


def parse_markup(marked_text: str) -> ParsedMarkup:
    """Parse ``[[LABEL:text]]`` markup without changing any plain text."""
    plain_parts: list[str] = []
    spans: list[MarkupSpan] = []
    cursor = 0
    plain_length = 0

    while cursor < len(marked_text):
        opening = marked_text.find("[[", cursor)
        closing = marked_text.find("]]", cursor)
        if closing != -1 and (opening == -1 or closing < opening):
            raise MarkupError("Unmatched closing markup delimiter")
        if opening == -1:
            plain = marked_text[cursor:]
            plain_parts.append(plain)
            plain_length += len(plain)
            break

        plain = marked_text[cursor:opening]
        plain_parts.append(plain)
        plain_length += len(plain)

        content_start = opening + 2
        closing = marked_text.find("]]", content_start)
        if closing == -1:
            raise MarkupError("Unclosed span markup")
        content = marked_text[content_start:closing]
        if "[[" in content:
            raise MarkupError("Nested or overlapping span markup is not allowed")
        header, separator, span_text = content.partition(":")
        if not separator:
            raise MarkupError("Span markup must contain ':' after its label")
        if not span_text:
            raise MarkupError("Span text must not be empty")

        label, subtype = _parse_header(header)
        start = plain_length
        end = start + len(span_text)
        spans.append(MarkupSpan(label, span_text, start, end, subtype))
        plain_parts.append(span_text)
        plain_length = end
        cursor = closing + 2

    return ParsedMarkup("".join(plain_parts), tuple(spans))


def render_markup(parsed: ParsedMarkup) -> str:
    """Render a parsed annotation, checking span ranges and subtype rules."""
    parts: list[str] = []
    cursor = 0
    for span in parsed.spans:
        if span.start < cursor or span.end <= span.start:
            raise MarkupError("Spans must be non-empty, ordered, and non-overlapping")
        if span.end > len(parsed.text):
            raise MarkupError("Span offsets exceed the source text")
        if parsed.text[span.start : span.end] != span.text:
            raise MarkupError("Span text does not match its source offsets")
        label, subtype = _parse_header(
            f"{span.label}/{span.subtype}" if span.subtype is not None else span.label
        )
        if label == "EDIT_ACTION" and subtype is None:
            raise MarkupError("EDIT_ACTION spans require a valid subtype")
        if "[[" in span.text or "]]" in span.text:
            raise MarkupError("Span text cannot contain markup delimiters")

        plain = parsed.text[cursor : span.start]
        if "[[" in plain or "]]" in plain:
            raise MarkupError("Plain text cannot contain markup delimiters")
        parts.append(plain)
        header = label if subtype is None else f"{label}/{subtype}"
        parts.append(f"[[{header}:{span.text}]]")
        cursor = span.end

    plain = parsed.text[cursor:]
    if "[[" in plain or "]]" in plain:
        raise MarkupError("Plain text cannot contain markup delimiters")
    parts.append(plain)
    return "".join(parts)


def round_trip(marked_text: str) -> ParsedMarkup:
    """Parse and render markup, raising if its canonical form changes."""
    parsed = parse_markup(marked_text)
    if render_markup(parsed) != marked_text:
        raise MarkupError("Markup does not round-trip exactly")
    return parsed
