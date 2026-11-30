import json
import sys

from intent_ml.encoder.infer import ModelIntentParser

if __name__ == "__main__":
    p = ModelIntentParser()
    print(p.parse_raw(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else "mixed").model_dump_json(indent=2))