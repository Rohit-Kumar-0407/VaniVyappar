"""Tenant-agnostic gazetteers used by the synthetic generator.

Names are generic Indian wholesale-grocery terms and common aliases, not any
real customer's data. The model learns span patterns, not tenant entities.
"""

from __future__ import annotations

PRODUCTS: dict[str, list[str]] = {
    "hi": [
        "सरसों का तेल", "सूरजमुखी तेल", "गेहूं", "चावल", "बासमती चावल", "दाल", "चना दाल",
        "शक्कर", "नमक", "दूध", "बिस्किट", "साबुन", "कागज", "पेन",
    ],
    "hi_en": [
        "sarson ka tel", "sunflower oil", "gehu", "chawal", "basmati rice", "dal",
        "chana dal", "shakkar", "namak", "doodh", "biscuit", "sabun", "copy", "pen",
    ],
    "en": [
        "mustard oil", "sunflower oil", "wheat", "rice", "basmati rice", "lentils",
        "chana dal", "sugar", "salt", "milk", "biscuits", "soap", "notebook", "pens",
    ],
}

CUSTOMERS: dict[str, list[str]] = {
    "hi": ["राहुल भाई", "श्रीमती शर्मा", "गupta जी", "किराना स्वामी", "मेहता साहब"],
    "hi_en": ["Rahul bhai", "Sharma ji", "Gupta sir", "Kirana Swami", "Mehta sahab"],
    "en": ["Rahul Traders", "Sharma Stores", "Gupta & Sons", "Mehta Mart", "Ravi Kumar"],
}

QUANTITIES = ["1", "2", "3", "5", "10", "12", "20", "25", "50", "100",
              "ek", "do", "teen", "chaar", "paanch", "das", "bees", "pachchis",
              "एक", "दो", "तीन", "चार", "पाँच", "दस", "बीस"]

UNITS = {
    "hi": ["किलो", "लीटर", "पैकेट", "पेटी", "डिब्बा", "दर्जन"],
    "hi_en": ["kilo", "liter", "packet", "peti", "carton", "dozen"],
    "en": ["kg", "litre", "packet", "box", "carton", "dozen"],
}

DATE_EXPR = {
    "hi": ["आज", "कल", "परसों", "अगले सोमवार", "शुक्रवार को"],
    "hi_en": ["aaj", "kal", "parso", "agale somvar", "shukravar ko"],
    "en": ["today", "tomorrow", "day after tomorrow", "next Monday", "on Friday"],
}

TIME_EXPR = {
    "hi": ["सुबह", "दोपहर", "शाम", "रात", "पाँच बजे", "साढ़े चार बजे"],
    "hi_en": ["subah", "dopahar", "shaam", "raat", "5 baje", "4:30 baje"],
    "en": ["morning", "afternoon", "evening", "night", "5 pm", "before 6 pm"],
}

ORDER_REF = {
    "hi": ["पिछला ऑर्डर", "आज वाला ऑर्डर", "नंबर 12", "आख़िरी ऑर्डर"],
    "hi_en": ["pichhla order", "aaj wala order", "number 12", "last order"],
    "en": ["last order", "today's order", "order number 12", "pending order"],
}

STATUS_FILTER = {
    "hi": ["पेंडिंग", "पूरे हुए", "कैंसिल"],
    "hi_en": ["pending", "fulfilled", "cancelled"],
    "en": ["pending", "fulfilled", "cancelled"],
}

FILLERS = {
    "hi": ["तो", "यaar", "देखो", "ठीक है", "सुनो"],
    "hi_en": ["toh", "yaar", "dekho", "theek hai", "suno", "okay"],
    "en": ["so", "okay", "um", "please", "actually"],
}

CONNECTORS = {
    "hi": ["और", "फिर", ", ", "साथ ही"],
    "hi_en": ["aur", "phir", ", ", "along with"],
    "en": ["and", "then", ", ", "also"],
}
