from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass


@dataclass(frozen=True)
class CanonicalTerm:
    key: str
    label_vi: str
    label_en: str
    aliases: tuple[str, ...]


DISTRICT_TERMS: tuple[CanonicalTerm, ...] = (
    CanonicalTerm("district_1", "Quận 1", "District 1", ("quận 1", "quan 1", "district 1", "q1", "q.1", "d1")),
    CanonicalTerm("district_2", "Quận 2", "District 2", ("quận 2", "quan 2", "district 2", "q2", "q.2", "d2")),
    CanonicalTerm("district_3", "Quận 3", "District 3", ("quận 3", "quan 3", "district 3", "q3", "q.3", "d3")),
    CanonicalTerm("district_4", "Quận 4", "District 4", ("quận 4", "quan 4", "district 4", "q4", "q.4", "d4")),
    CanonicalTerm("district_5", "Quận 5", "District 5", ("quận 5", "quan 5", "district 5", "q5", "q.5", "d5")),
    CanonicalTerm("district_6", "Quận 6", "District 6", ("quận 6", "quan 6", "district 6", "q6", "q.6", "d6")),
    CanonicalTerm("district_7", "Quận 7", "District 7", ("quận 7", "quan 7", "district 7", "q7", "q.7", "d7")),
    CanonicalTerm("district_8", "Quận 8", "District 8", ("quận 8", "quan 8", "district 8", "q8", "q.8", "d8")),
    CanonicalTerm("district_10", "Quận 10", "District 10", ("quận 10", "quan 10", "district 10", "q10", "q.10", "d10")),
    CanonicalTerm("district_11", "Quận 11", "District 11", ("quận 11", "quan 11", "district 11", "q11", "q.11", "d11")),
    CanonicalTerm("district_12", "Quận 12", "District 12", ("quận 12", "quan 12", "district 12", "q12", "q.12", "d12")),
    CanonicalTerm(
        "binh_thanh",
        "Bình Thạnh",
        "Binh Thanh",
        ("bình thạnh", "binh thanh", "quận bình thạnh", "quan binh thanh", "binh thanh district"),
    ),
    CanonicalTerm(
        "phu_nhuan",
        "Phú Nhuận",
        "Phu Nhuan",
        ("phú nhuận", "phu nhuan", "quận phú nhuận", "quan phu nhuan", "phu nhuan district"),
    ),
    CanonicalTerm(
        "tan_binh",
        "Tân Bình",
        "Tan Binh",
        ("tân bình", "tan binh", "quận tân bình", "quan tan binh", "tan binh district"),
    ),
    CanonicalTerm(
        "tan_phu",
        "Tân Phú",
        "Tan Phu",
        ("tân phú", "tan phu", "quận tân phú", "quan tan phu", "tan phu district"),
    ),
    CanonicalTerm(
        "go_vap",
        "Gò Vấp",
        "Go Vap",
        ("gò vấp", "go vap", "quận gò vấp", "quan go vap", "go vap district"),
    ),
    CanonicalTerm(
        "binh_tan",
        "Bình Tân",
        "Binh Tan",
        ("bình tân", "binh tan", "quận bình tân", "quan binh tan", "binh tan district"),
    ),
    CanonicalTerm(
        "thu_duc",
        "Thủ Đức",
        "Thu Duc",
        (
            "thủ đức",
            "thu duc",
            "quận thủ đức",
            "quan thu duc",
            "tp thủ đức",
            "tp. thủ đức",
            "tp thu duc",
            "thu duc city",
        ),
    ),
)

CUISINE_TERMS: tuple[CanonicalTerm, ...] = (
    CanonicalTerm("vietnamese", "Ẩm thực Việt", "Vietnamese", ("ẩm thực việt", "món việt", "vietnamese")),
    CanonicalTerm("japanese", "Nhật Bản", "Japanese", ("nhật bản", "món nhật", "japanese")),
    CanonicalTerm(
        "chinese_dimsum",
        "Dimsum & Hoa",
        "Dimsum & Chinese",
        ("dimsum & hoa", "dimsum & chinese", "dimsum", "món hoa", "chinese"),
    ),
    CanonicalTerm("hotpot", "Lẩu", "Hotpot", ("lẩu", "hotpot")),
    CanonicalTerm("bbq", "Nướng", "BBQ", ("nướng", "bbq")),
    CanonicalTerm("seafood", "Hải sản", "Seafood", ("hải sản", "seafood")),
    CanonicalTerm(
        "vegetarian",
        "Ẩm thực Chay",
        "Vegetarian",
        ("ẩm thực chay", "món chay", "chay", "vegetarian"),
    ),
    CanonicalTerm("european", "Ẩm thực Âu", "European", ("ẩm thực âu", "món âu", "european")),
    CanonicalTerm("traditional", "Truyền thống", "Traditional", ("truyền thống", "traditional")),
    CanonicalTerm("street_food", "Ẩm thực đường phố", "Street Food", ("ẩm thực đường phố", "street food")),
    CanonicalTerm("fusion", "Fusion", "Fusion", ("fusion",)),
)

AMENITY_TERMS: tuple[CanonicalTerm, ...] = (
    CanonicalTerm(
        "private_room",
        "Phòng riêng",
        "Private Room",
        ("phòng riêng", "private room", "phòng vip", "private vip room"),
    ),
    CanonicalTerm("parking", "Chỗ đậu ô tô", "Parking", ("chỗ đậu ô tô", "bãi đỗ xe", "parking")),
    CanonicalTerm(
        "outdoor_seating",
        "Bàn ngoài trời",
        "Outdoor Seating",
        ("bàn ngoài trời", "outdoor seating", "sân vườn"),
    ),
    CanonicalTerm("kid_friendly", "Ghế trẻ em", "Kid Friendly", ("ghế trẻ em", "kid friendly")),
    CanonicalTerm("projector", "Có máy chiếu", "Projector", ("có máy chiếu", "máy chiếu", "projector")),
    CanonicalTerm("free_wifi", "Wi-Fi miễn phí", "Free Wi-Fi", ("wi-fi miễn phí", "free wi-fi", "free wifi")),
    CanonicalTerm("wifi", "Wi-Fi", "Wi-Fi", ("wi-fi", "wifi")),
    CanonicalTerm("air_conditioning", "Điều hòa", "Air Conditioning", ("điều hòa", "máy lạnh", "air conditioning")),
    CanonicalTerm(
        "wheelchair_accessible",
        "Tiếp cận xe lăn",
        "Wheelchair Accessible",
        ("tiếp cận xe lăn", "wheelchair accessible"),
    ),
    CanonicalTerm("riverside", "Gần sông", "Riverside", ("gần sông", "riverside")),
)

_SPLIT_CUISINE_RE = re.compile(r"\s*(?:,|&|/)\s*")


def normalize_token(value: str) -> str:
    cleaned = unicodedata.normalize("NFC", value).strip()
    cleaned = " ".join(cleaned.split())
    return cleaned.casefold()


def _build_lookup(terms: tuple[CanonicalTerm, ...]) -> tuple[dict[str, CanonicalTerm], dict[str, CanonicalTerm]]:
    by_key: dict[str, CanonicalTerm] = {}
    by_alias: dict[str, CanonicalTerm] = {}
    for term in terms:
        by_key[term.key] = term
        by_alias[term.key] = term
        by_alias[normalize_token(term.label_vi)] = term
        by_alias[normalize_token(term.label_en)] = term
        for alias in term.aliases:
            by_alias[normalize_token(alias)] = term
    return by_key, by_alias


_DISTRICT_BY_KEY, _DISTRICT_BY_ALIAS = _build_lookup(DISTRICT_TERMS)
_CUISINE_BY_KEY, _CUISINE_BY_ALIAS = _build_lookup(CUISINE_TERMS)
_AMENITY_BY_KEY, _AMENITY_BY_ALIAS = _build_lookup(AMENITY_TERMS)


def resolve_district(value: str | None) -> tuple[str, str, str] | None:
    if not value:
        return None
    raw = " ".join(unicodedata.normalize("NFC", value).strip().split())
    if not raw:
        return None
    norm = raw.casefold()
    term = _DISTRICT_BY_ALIAS.get(norm)
    if term:
        return term.key, term.label_vi, term.label_en
    return raw, raw, raw


def resolve_cuisine_parts(value: str | None) -> list[tuple[str, str, str, str]]:
    """
    Returns tuples of `(value_key, label_vi, label_en, raw_part)`.
    Whole-string exact aliases (e.g. "Dimsum & Hoa") match before splitting compound strings.
    """
    if not value:
        return []
    raw = " ".join(unicodedata.normalize("NFC", value).strip().split())
    if not raw:
        return []
    whole_term = _CUISINE_BY_ALIAS.get(raw.casefold())
    if whole_term:
        return [(whole_term.key, whole_term.label_vi, whole_term.label_en, raw)]

    parts: list[tuple[str, str, str, str]] = []
    seen_keys: set[str] = set()
    for segment in _SPLIT_CUISINE_RE.split(raw):
        cleaned = segment.strip()
        if not cleaned:
            continue
        term = _CUISINE_BY_ALIAS.get(cleaned.casefold())
        if term:
            key, label_vi, label_en = term.key, term.label_vi, term.label_en
        else:
            key, label_vi, label_en = cleaned.casefold(), cleaned, cleaned
        if key not in seen_keys:
            seen_keys.add(key)
            parts.append((key, label_vi, label_en, cleaned))
    return parts


def resolve_amenity(value: str | None) -> tuple[str, str, str] | None:
    if not value:
        return None
    raw = " ".join(unicodedata.normalize("NFC", value).strip().split())
    if not raw:
        return None
    term = _AMENITY_BY_ALIAS.get(raw.casefold())
    if term:
        return term.key, term.label_vi, term.label_en
    return raw.casefold(), raw, raw


def district_matches(venue_district: str | None, filter_value: str) -> bool:
    target = resolve_district(filter_value)
    actual = resolve_district(venue_district)
    if not target or not actual:
        return False
    return actual[0].casefold() == target[0].casefold()


def cuisine_matches(venue_cuisine: str | None, filter_value: str) -> bool:
    target_parts = resolve_cuisine_parts(filter_value)
    actual_parts = resolve_cuisine_parts(venue_cuisine)
    if not target_parts or not actual_parts:
        return False
    target_keys = {part[0].casefold() for part in target_parts}
    actual_keys = {part[0].casefold() for part in actual_parts}
    return target_keys.issubset(actual_keys)


def amenity_matches(venue_amenities: list[str] | None, filter_value: str) -> bool:
    target = resolve_amenity(filter_value)
    if not target:
        return False
    target_key = target[0].casefold()
    for item in venue_amenities or []:
        resolved = resolve_amenity(str(item))
        if resolved and resolved[0].casefold() == target_key:
            return True
    return False


def district_canonical_term(value: str | None) -> CanonicalTerm | None:
    if not value:
        return None
    return _DISTRICT_BY_ALIAS.get(normalize_token(value))


def district_query_aliases(value: str | None) -> tuple[str, ...]:
    term = district_canonical_term(value)
    if not term:
        return ()
    return tuple({term.label_vi, term.label_en, *term.aliases})


def _aggregate_options(
    entries: list[tuple[str, str, str, str]],
) -> list[dict[str, object]]:
    grouped: dict[str, dict[str, object]] = {}
    for value_key, label_vi, label_en, raw_value in entries:
        canon_lookup = value_key.casefold()
        existing = grouped.get(canon_lookup)
        if existing is None:
            grouped[canon_lookup] = {
                "value": value_key,
                "label_vi": label_vi,
                "label_en": label_en,
                "aliases": [raw_value] if raw_value else [],
            }
        else:
            aliases: list[str] = existing["aliases"]  # type: ignore[assignment]
            if raw_value and raw_value not in aliases:
                aliases.append(raw_value)
    for item in grouped.values():
        aliases = item["aliases"]  # type: ignore[assignment]
        aliases.sort(key=lambda s: s.casefold())
    return sorted(grouped.values(), key=lambda item: str(item["label_vi"]).casefold())


def build_district_options(raw_districts: list[str]) -> list[dict[str, object]]:
    entries: list[tuple[str, str, str, str]] = []
    for raw in raw_districts:
        resolved = resolve_district(raw)
        if resolved:
            value_key, label_vi, label_en = resolved
            raw_clean = " ".join(unicodedata.normalize("NFC", raw).strip().split())
            entries.append((value_key, label_vi, label_en, raw_clean))
    return _aggregate_options(entries)


def build_cuisine_options(raw_cuisines: list[str]) -> list[dict[str, object]]:
    entries: list[tuple[str, str, str, str]] = []
    for raw in raw_cuisines:
        entries.extend(resolve_cuisine_parts(raw))
    return _aggregate_options(entries)


def build_amenity_options(raw_amenities: list[str]) -> list[dict[str, object]]:
    entries: list[tuple[str, str, str, str]] = []
    for raw in raw_amenities:
        resolved = resolve_amenity(raw)
        if resolved:
            value_key, label_vi, label_en = resolved
            raw_clean = " ".join(unicodedata.normalize("NFC", raw).strip().split())
            entries.append((value_key, label_vi, label_en, raw_clean))
    return _aggregate_options(entries)


def recommendation_cuisine_options(raw_cuisines: list[str]) -> list[str]:
    return [str(opt["label_vi"]) for opt in build_cuisine_options(raw_cuisines)]
