.PHONY: data train-baseline train calibrate export eval validate-inputs test lint typecheck check

data:
	PYTHONPATH=src python3 -m intent_ml.data.build

train-baseline:
	PYTHONPATH=src python3 -m intent_ml.baseline.train

train calibrate export eval:
	@echo "Target '$@' is planned for a later phase and is not implemented." >&2
	@exit 2

validate-inputs:
	PYTHONPATH=src python3 -m intent_ml.data.validate

test:
	python3 -m pytest

lint:
	ruff check src tests

typecheck:
	mypy src

check: lint typecheck test
