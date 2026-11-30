# ML Workstream Assumptions

- The configured `Shlok140108/VyapaarVaani` repository is the source of truth;
  the separately attached Documents folder is not in scope.
- The package supports Python 3.11 and uses Pydantic v2. The current local
  interpreter may be newer, but no runtime-specific behavior is required.
- Intent, span-label, edit-action, and language inventories are the initial
  versioned schema. Languages are `hi`, `hinglish`, `en`, and `mixed`. Adding
  labels or languages requires an intentional schema change.
- BIO tags are aligned to non-whitespace tokens while all annotations retain
  Python string character offsets. An annotation must start and end on token
  boundaries; its source text is preserved verbatim.
- Handwritten seed/golden annotations use the strict inline markup parser;
  converters, not contributors, calculate character offsets. EDIT_ACTION spans
  require one of the five declared subtypes.
- Empty data placeholders are intentionally not examples. C1 reports missing
  coverage until collaborators provide the requested files.
- Confidence values are finite probabilities in the inclusive range [0, 1].
  M1 validates the shape only; it does not claim that confidence is calibrated.
- No external APIs, models, tokenizers, or datasets are used in M1. Model and
  dataset acquisition requires the approvals and license checks in the plan.
- Backend normalization, entity-ID resolution, database access, and
  elision/carry-over are explicitly outside this ML workstream.
