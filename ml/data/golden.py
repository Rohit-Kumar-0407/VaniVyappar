"""Hand-written golden set (73 cases). NEVER used for training or tuning.

Used by the Phase 5 offline golden suite through /v1/text. Wording is distinct
from the seed set and from generated templates. Includes ambiguity and
code-mixing: bare times, relative days, honorifics, unknown names, multiple
candidates, compound utterances, and undo.
"""

from __future__ import annotations

GOLDEN_UTTERANCES: tuple[tuple[str, str, str], ...] = (
    # --- add_stock (10) ---
    ("hi_en", "add_stock", "{PRODUCT|sunflower oil} {QTY|teen} {UNIT|liter} aa gaya tha"),
    ("hi_en", "add_stock", "godown mein {PRODUCT|basmati} {QTY|pachchis} {UNIT|kilo} rakho"),
    ("hi", "add_stock", "{PRODUCT|बिस्किट} {QTY|बारह} {UNIT|पैकेट} जोड़ दीजिए"),
    ("en", "add_stock", "we just got {QTY|8} {UNIT|boxes} of {PRODUCT|notebook}"),
    ("hi_en", "add_stock", "{PRODUCT|atta} {QTY|do sau} {UNIT|kilo} mila hai aaj"),
    ("hi_en", "add_stock", "{PRODUCT|soap} {QTY|saat} {UNIT|dozen} stock mein aa gaya"),
    ("hi", "add_stock", "{PRODUCT|सूरजमुखी तेल} {QTY|पाँच} {UNIT|लीटर} डाल दो"),
    ("en", "add_stock", "top up {PRODUCT|lentils} with {QTY|18} {UNIT|kg}"),
    ("hi_en", "add_stock", "{PRODUCT|chana dal} {QTY|chaar} {UNIT|carton} aaye the kal"),
    ("hi_en", "add_stock", "{PRODUCT|pens} {QTY|unnees} {UNIT|dozen} add karna tha"),

    # --- create_order (13) ---
    ("hi_en", "create_order", "{CUSTOMER|Mehta sahab} ke liye {PRODUCT|namak} {QTY|paanch} {UNIT|peti} ka order likho"),
    ("hi_en", "create_order", "{CUSTOMER|Kirana Swami} ka {PRODUCT|biscuit} {QTY|das} {UNIT|carton} order pakka karo"),
    ("hi", "create_order", "{CUSTOMER|श्रीमती शर्मा} के लिए {PRODUCT|दाल} {QTY|तीन} {UNIT|किलो} ऑर्डर बनाइए"),
    ("en", "create_order", "book an order for {CUSTOMER|Gupta & Sons}: {PRODUCT|sunflower oil} {QTY|6} {UNIT|litres}"),
    ("hi_en", "create_order", "{CUSTOMER|Ravi Kumar} ko {PRODUCT|gehu} {QTY|pachas} {UNIT|kilo} bhejna hai order karke"),
    ("hi_en", "create_order", "{CUSTOMER|Sharma Stores} ka order {PRODUCT|pen} {QTY|bees} {UNIT|dozen}, {DATE_EXPR|parso} {TIME_EXPR|dopahar} deliver"),
    ("en", "create_order", "{CUSTOMER|Rahul Traders} needs {PRODUCT|salt} {QTY|40} {UNIT|kg}, deliver {DATE_EXPR|Friday} {TIME_EXPR|evening}"),
    ("hi_en", "create_order", "{CUSTOMER|Gupta sir} ke liye {PRODUCT|shakkar} {QTY|das} {UNIT|kilo} aur {PRODUCT|sabun} {QTY|do} {UNIT|carton} order karo"),
    ("hi_en", "create_order", "{CUSTOMER|unknown trader} ka {PRODUCT|chawal} {QTY|doo} {UNIT|kilo} order bana do"),
    ("hi_en", "create_order", "{CUSTOMER|Rahul} aur {CUSTOMER|Rahul Traders} dono ke liye order likho"),
    ("hi_en", "create_order", "{CUSTOMER|Rahul bhai} ko {PRODUCT|koi naya masala} {QTY|paanch} {UNIT|packet} do"),
    ("hi_en", "create_order", "{CUSTOMER|Mehta Mart} ka pending order {PRODUCT|atta} {QTY|bees} {UNIT|kilo} confirm kar do"),
    ("en", "create_order", "please make order for {CUSTOMER|Ravi Kumar} with {PRODUCT|rice} {QTY|15} {UNIT|kg} and {PRODUCT|soap} {QTY|3} {UNIT|boxes}"),

    # --- check_stock (7) ---
    ("hi_en", "check_stock", "{PRODUCT|gehu} ka stock ab kya hai"),
    ("hi", "check_stock", "{PRODUCT|शक्कर} का स्टॉक कितना बचा है"),
    ("en", "check_stock", "do we still have {PRODUCT|soap} in stock"),
    ("hi_en", "check_stock", "{PRODUCT|sabun} {LOW_FLAG|kam} lag raha hai, stock dekho"),
    ("hi_en", "check_stock", "{PRODUCT|naya masala} ka stock bataiye"),
    ("hi_en", "check_stock", "{PRODUCT|doodh} aur {PRODUCT|biscuit} ka stock dekh lo"),
    ("en", "check_stock", "inventory of {PRODUCT|notebook} kitni hai"),

    # --- list_orders (5) ---
    ("hi_en", "list_orders", "{STATUS_FILTER|cancelled} order list dikhaiye"),
    ("en", "list_orders", "can I see all the orders please"),
    ("hi_en", "list_orders", "{CUSTOMER|Mehta sahab} ke order dikhao"),
    ("hi", "list_orders", "{STATUS_FILTER|pending} ऑर्डर लिस्ट"),
    ("en", "list_orders", "show {STATUS_FILTER|fulfilled} orders for {CUSTOMER|Ravi Kumar}"),

    # --- list_deliveries (5) ---
    ("hi_en", "list_deliveries", "{DATE_EXPR|parso} ki delivery list bhejo"),
    ("en", "list_deliveries", "what deliveries are due {DATE_EXPR|tomorrow}"),
    ("hi_en", "list_deliveries", "{DATE_EXPR|aaj} {TIME_EXPR|shaam} tak ki deliveries"),
    ("hi_en", "list_deliveries", "{CUSTOMER|Gupta sir} ki delivery schedule kya hai"),
    ("en", "list_deliveries", "show deliveries before {TIME_EXPR|6 pm}"),

    # --- create_delivery (4) ---
    ("hi_en", "create_delivery", "{CUSTOMER|Ravi Kumar} ka order {DATE_EXPR|parso} {TIME_EXPR|subah} bhejo"),
    ("en", "create_delivery", "set delivery for {ORDER_REF|pending order} on {DATE_EXPR|Friday}"),
    ("hi_en", "create_delivery", "{ORDER_REF|number 12} {DATE_EXPR|kal} {TIME_EXPR|5 baje} schedule kar do"),
    ("hi", "create_delivery", "{CUSTOMER|मेहता साहब} का ऑर्डर {DATE_EXPR|कल} डिलीवर करें"),

    # --- edit_order (4) ---
    ("hi_en", "edit_order", "{ORDER_REF|number 12} mein {PRODUCT|namak} {QTY|saat} {UNIT|kilo} kar do"),
    ("en", "edit_order", "update {ORDER_REF|today's order} {PRODUCT|rice} to {QTY|35} {UNIT|kg}"),
    ("hi_en", "edit_order", "{ORDER_REF|pending order} ko {EDIT_ACTION|wapas le lo}"),
    ("hi", "edit_order", "{ORDER_REF|आख़िरी ऑर्डर} रद्द कर दें"),

    # --- delivery status (5) ---
    ("hi_en", "mark_delivery_done", "{CUSTOMER|Kirana Swami} ki delivery full ho gayi"),
    ("hi_en", "mark_delivery_done", "{CUSTOMER|Mehta sahab} ko {QTY|das} {UNIT|kilo} पहुँचा दिया"),
    ("en", "mark_delivery_done", "{CUSTOMER|Gupta & Sons} delivery complete mark kar do"),
    ("hi_en", "mark_delivery_missed", "{CUSTOMER|Sharma Stores} ki delivery nahi ho payi"),
    ("en", "mark_delivery_missed", "mark {CUSTOMER|Mehta Mart} delivery as missed"),

    # --- undo_last (3) ---
    ("hi_en", "undo_last", "jo abhi kiya tha wapas kar do"),
    ("en", "undo_last", "please revert that last change"),
    ("hi", "undo_last", "आख़िरी काम वापस ले लो"),

    # --- compound (7) ---
    ("hi_en", "add_stock+create_order", "{PRODUCT|namak} {QTY|das} {UNIT|peti} aaye hain aur {CUSTOMER|Mehta sahab} ka order bana do"),
    ("hi_en", "add_stock+check_stock", "{PRODUCT|biscuit} {QTY|bees} {UNIT|carton} mila, ab stock batao"),
    ("en", "check_stock+create_order", "check {PRODUCT|rice} stock then order {QTY|25} {UNIT|kg} for {CUSTOMER|Gupta & Sons}"),
    ("hi_en", "create_order+create_delivery", "{CUSTOMER|Ravi Kumar} ka order {PRODUCT|tel} {QTY|do} {UNIT|peti} banao, {DATE_EXPR|kal} bhejo"),
    ("hi_en", "add_stock+add_stock", "{PRODUCT|sarson ka tel} {QTY|paanch} {UNIT|liter} aur {PRODUCT|gehu} {QTY|bees} {UNIT|kilo} add karo"),
    ("hi_en", "list_orders+list_deliveries", "{STATUS_FILTER|pending} orders dikhao, saath hi kal ki deliveries bhi"),
    ("en", "undo_last+check_stock", "undo that then tell me {PRODUCT|salt} stock"),

    # --- extra edge cases (10) ---
    ("hi_en", "add_stock", "{PRODUCT|तेल} {QTY|दस} {UNIT|लीटर} जोड़ दो"),
    ("hi_en", "create_order", "{CUSTOMER|राहुल भाई} के लिए {PRODUCT|चावल} {QTY|तीन} {UNIT|किलो} ऑर्डर"),
    ("en", "add_stock", "add {QTY|7} {UNIT|packets} of {PRODUCT|salt} to inventory"),
    ("hi_en", "check_stock", "क्या {PRODUCT|नमक} का स्टॉक कम है"),
    ("hi_en", "create_order", "{CUSTOMER|Rahul bhai} ka order {PRODUCT|chawal} {QTY|chaar} {UNIT|kilo} banao {TIME_EXPR|5 baje} tak"),
    ("hi_en", "list_deliveries", "{DATE_EXPR|kal} ya {DATE_EXPR|parso} ki delivery list dikhao"),
    ("en", "create_order", "kindly create order for {CUSTOMER|Ravi Kumar} with {PRODUCT|biscuits} {QTY|36} {UNIT|packets}"),
    ("hi_en", "mark_delivery_done", "{CUSTOMER|Mehta sahab} ki delivery {QTY|baarah} {UNIT|kilo} kar di"),
    ("hi_en", "undo_last", "jo order abhi banaya tha wapas karo"),
    ("hi_en", "check_stock", "{PRODUCT|tel} aur {PRODUCT|chawal} ka stock batao"),
)
