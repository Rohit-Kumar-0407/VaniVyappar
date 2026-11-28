"""Template families for synthetic data generation.

Slots are written as <LABEL:gazetteer>. Rendered examples of every family are
split deterministically across train/dev/test; exact transcript leakage is
blocked by the generator and the hand-written golden set is separate.
"""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class Template:
    family: str
    language: str
    intent: str
    parts: tuple[str, ...]


def t(family: str, language: str, intent: str, *parts: str) -> Template:
    return Template(family, language, intent, parts)


TEMPLATES: tuple[Template, ...] = (
    # Early-sorted families give the model broad dative/scheduling coverage;
    # they are distinct phrasings, not copies of held-out families.
    t("a_order_dative", "hi", "create_order", "<CUSTOMER:customers>", "को", "<QTY:quantities>", "<UNIT:units>", "<PRODUCT:products>", "दो"),
    t("a_order_dative", "hi_en", "create_order", "<CUSTOMER:customers>", "ko", "<QTY:quantities>", "<UNIT:units>", "<PRODUCT:products>", "do"),
    t("a_order_give", "hi_en", "create_order", "<CUSTOMER:customers>", "ko", "<PRODUCT:products>", "<QTY:quantities>", "<UNIT:units>", "bhej do"),
    t("a_order_give", "en", "create_order", "order", "<QTY:quantities>", "<UNIT:units>", "<PRODUCT:products>", "for", "<CUSTOMER:customers>"),
    t("a_delivery_set", "hi_en", "create_delivery", "<CUSTOMER:customers>", "ka", "order", "<DATE_EXPR:date>", "schedule", "kar do"),
    t("a_delivery_set", "en", "create_delivery", "set delivery", "for", "<CUSTOMER:customers>", "<DATE_EXPR:date>", "<TIME_EXPR:time>"),
    t("a_delivery_ship", "hi_en", "create_delivery", "<ORDER_REF:order>", "<DATE_EXPR:date>", "bhejo"),
    t("a_stock_got", "hi_en", "add_stock", "<PRODUCT:products>", "<QTY:quantities>", "<UNIT:units>", "mil gaye"),

    # --- add_stock ---
    t("add_plain", "hi_en", "add_stock", "<PRODUCT:products>", "<QTY:quantities>", "<UNIT:units>", "add", "karo"),
    t("add_plain", "hi", "add_stock", "<PRODUCT:products>", "<QTY:quantities>", "<UNIT:units>", "joD", "do"),
    t("add_plain", "en", "add_stock", "add", "<QTY:quantities>", "<UNIT:units>", "of", "<PRODUCT:products>"),
    t("add_receive", "hi_en", "add_stock", "<PRODUCT:products>", "<QTY:quantities>", "<UNIT:units>", "aaye", "hain"),
    t("add_receive", "hi", "add_stock", "<PRODUCT:products>", "<QTY:quantities>", "<UNIT:units>", "aaye", "hain"),
    t("add_receive", "en", "add_stock", "received", "<QTY:quantities>", "<UNIT:units>", "<PRODUCT:products>"),
    t("add_stock_check", "hi_en", "add_stock", "<PRODUCT:products>", "ka", "stock", "<QTY:quantities>", "<UNIT:units>", "badhao"),
    t("add_stock_check", "en", "add_stock", "increase", "stock", "of", "<PRODUCT:products>", "by", "<QTY:quantities>", "<UNIT:units>"),
    t("add_fill", "hi_en", "add_stock", "<PRODUCT:products>", "<QTY:quantities>", "<UNIT:units>", "aa gaye", "theek"),
    t("add_fill", "hi", "add_stock", "<PRODUCT:products>", "<QTY:quantities>", "<UNIT:units>", "mil gaye", "hain"),

    # --- create_order ---
    t("order_basic", "hi_en", "create_order", "<CUSTOMER:customers>", "ke", "liye", "<PRODUCT:products>", "<QTY:quantities>", "<UNIT:units>", "ka", "order", "banao"),
    t("order_basic", "hi", "create_order", "<CUSTOMER:customers>", "के", "लिए", "<PRODUCT:products>", "<QTY:quantities>", "<UNIT:units>", "का", "ऑर्डर", "बनाओ"),
    t("order_basic", "en", "create_order", "create", "order", "for", "<CUSTOMER:customers>", "<PRODUCT:products>", "<QTY:quantities>", "<UNIT:units>"),
    t("order_delivery", "hi_en", "create_order", "<CUSTOMER:customers>", "ka", "order", "<PRODUCT:products>", "<QTY:quantities>", "<UNIT:units>", "<DATE_EXPR:date>", "<TIME_EXPR:time>", "deliver"),
    t("order_delivery", "en", "create_order", "order", "for", "<CUSTOMER:customers>", "deliver", "<DATE_EXPR:date>", "<TIME_EXPR:time>"),
    t("order_short", "hi_en", "create_order", "<CUSTOMER:customers>", "ko", "<QTY:quantities>", "<UNIT:units>", "<PRODUCT:products>", "do"),
    t("order_short", "hi", "create_order", "<CUSTOMER:customers>", "को", "<QTY:quantities>", "<UNIT:units>", "<PRODUCT:products>", "दो"),
    t("order_multi", "hi_en", "create_order", "<CUSTOMER:customers>", "ka", "order", "<PRODUCT:products>", "<QTY:quantities>", "<UNIT:units>", "aur", "<PRODUCT:products>", "<QTY:quantities>", "<UNIT:units>"),
    t("order_multi", "en", "create_order", "order", "for", "<CUSTOMER:customers>", "<PRODUCT:products>", "<QTY:quantities>", "<UNIT:units>", "and", "<PRODUCT:products>", "<QTY:quantities>", "<UNIT:units>"),

    # --- check_stock ---
    t("check_plain", "hi_en", "check_stock", "<PRODUCT:products>", "ka", "stock", "kitna", "hai"),
    t("check_plain", "hi", "check_stock", "<PRODUCT:products>", "का", "स्टॉक", "कितना", "है"),
    t("check_plain", "en", "check_stock", "how", "much", "<PRODUCT:products>", "stock", "is", "there"),
    t("check_low", "hi_en", "check_stock", "<PRODUCT:products>", "ka", "stock", "kam", "hai", "kya"),
    t("check_low", "en", "check_stock", "is", "<PRODUCT:products>", "stock", "low"),
    t("check_show", "hi_en", "check_stock", "<PRODUCT:products>", "dikhao", "stock"),
    t("check_show", "hi", "check_stock", "<PRODUCT:products>", "का", "स्टॉक", "दिखाओ"),

    # --- list_orders ---
    t("list_orders", "hi_en", "list_orders", "<STATUS_FILTER:status>", "orders", "dikhao"),
    t("list_orders", "hi", "list_orders", "<STATUS_FILTER:status>", "ऑर्डर", "दिखाओ"),
    t("list_orders", "en", "list_orders", "show", "me", "<STATUS_FILTER:status>", "orders"),
    t("list_orders_cust", "hi_en", "list_orders", "<CUSTOMER:customers>", "ke", "sab", "orders"),
    t("list_orders_cust", "en", "list_orders", "all", "orders", "of", "<CUSTOMER:customers>"),

    # --- list_deliveries ---
    t("list_deliv", "hi_en", "list_deliveries", "<DATE_EXPR:date>", "ki", "deliveries", "dikhao"),
    t("list_deliv", "hi", "list_deliveries", "<DATE_EXPR:date>", "की", "डिलीवरी", "दिखाओ"),
    t("list_deliv", "en", "list_deliveries", "show", "deliveries", "for", "<DATE_EXPR:date>"),
    t("list_deliv_time", "hi_en", "list_deliveries", "<DATE_EXPR:date>", "<TIME_EXPR:time>", "ke", "andar", "delivery"),
    t("list_deliv_time", "en", "list_deliveries", "deliveries", "<DATE_EXPR:date>", "<TIME_EXPR:time>"),

    # --- create_delivery ---
    t("schedule", "hi_en", "create_delivery", "<CUSTOMER:customers>", "ka", "order", "<DATE_EXPR:date>", "<TIME_EXPR:time>", "schedule"),
    t("schedule", "en", "create_delivery", "schedule", "delivery", "for", "<CUSTOMER:customers>", "<DATE_EXPR:date>", "<TIME_EXPR:time>"),
    t("schedule_ref", "hi_en", "create_delivery", "<ORDER_REF:order>", "<DATE_EXPR:date>", "deliver", "kar do"),
    t("schedule_ref", "en", "create_delivery", "deliver", "<ORDER_REF:order>", "<DATE_EXPR:date>"),

    # --- edit_order ---
    t("edit_qty", "hi_en", "edit_order", "<ORDER_REF:order>", "me", "<PRODUCT:products>", "<QTY:quantities>", "<UNIT:units>", "kar do"),
    t("edit_qty", "en", "edit_order", "change", "<ORDER_REF:order>", "<PRODUCT:products>", "to", "<QTY:quantities>", "<UNIT:units>"),
    t("edit_cancel", "hi_en", "edit_order", "<ORDER_REF:order>", "cancel", "kar do"),
    t("edit_cancel", "en", "edit_order", "cancel", "<ORDER_REF:order>"),

    # --- mark_delivery_done / missed ---
    t("deliv_done", "hi_en", "mark_delivery_done", "<CUSTOMER:customers>", "ki", "delivery", "ho gayi"),
    t("deliv_done", "en", "mark_delivery_done", "mark", "delivery", "done", "for", "<CUSTOMER:customers>"),
    t("deliv_partial", "hi_en", "mark_delivery_done", "<CUSTOMER:customers>", "ko", "<QTY:quantities>", "<UNIT:units>", "diya", "baki", "kal"),
    t("deliv_missed", "hi_en", "mark_delivery_missed", "<CUSTOMER:customers>", "ki", "delivery", "miss", "ho gayi"),
    t("deliv_missed", "en", "mark_delivery_missed", "delivery", "for", "<CUSTOMER:customers>", "was", "missed"),

    # --- undo_last ---
    t("undo", "hi_en", "undo_last", "pichhla", "kaam", "wapas", "karo"),
    t("undo", "hi", "undo_last", "पिछला", "काम", "वापस", "करो"),
    t("undo", "en", "undo_last", "undo", "the", "last", "action"),
    t("undo_en", "en", "undo_last", "revert", "my", "last", "change"),
)
