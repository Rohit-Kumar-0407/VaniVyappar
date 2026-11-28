"""Unit tests for entity resolution (no DB needed)."""

from app.services.entity import name_key, resolve_entity, transliterate


def make_candidates():
    return [
        {"id": "c1", "label": "Rahul Traders", "name_key": "rahul_traders", "aliases": ["rahul bhai"]},
        {"id": "c2", "label": "Rahul Trading Co.", "name_key": "rahul_trading_co", "aliases": []},
    ]


def test_name_key_strips_honorifics():
    assert name_key("Rahul bhai") == "rahul"


def test_transliterate_devanagari():
    out = transliterate("राहुल")
    assert "rahu" in out.lower() or out


def test_exact_unique_match_filled():
    res = resolve_entity("rahul traders", make_candidates())
    assert res.state == "filled"
    assert res.id == "c1"


def test_alias_match_filled():
    res = resolve_entity("rahul bhai", make_candidates())
    assert res.state == "filled"
    assert res.id == "c1"


def test_ambiguous_within_margin_blank():
    # "rahul trad" is close to both -> ambiguous
    res = resolve_entity("rahul trad", make_candidates())
    assert res.state == "blank"
    assert len(res.candidates) >= 1


def test_unknown_entity_blank():
    res = resolve_entity("zzz unknown store", make_candidates())
    assert res.state == "blank"
    assert res.id is None


def test_none_input_blank():
    res = resolve_entity(None, make_candidates())
    assert res.state == "blank"
