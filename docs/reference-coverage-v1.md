# AES-12 reference coverage — provisional independent baseline

This is a separate experimental reference cost model, not HCA DomainDemandV1,
not a change to Legacy Reference or v2.1, and not evidence of human speed or fatigue.
It intentionally assigns finite costs to all 54 supported notation tokens.
The coefficients are inherited from the frozen Legacy outer and experimental slice
inputs, without state clipping. No fitted coefficient is claimed.

For layer turns let q be 1 for quarter and 2 for half turns.
Costs are (0.6 q f, 2 q g, 0.1 q o, q c), using the old input coefficients.
For simultaneous wide turns take the componentwise maximum of outer and
associated slice loads before applying q. For whole-cube rotation use the
explicit convention (0,1,q,1). Zero finger *cost* here excludes whole-cube
rotations by definition; it does not mean no actual finger effort.
The wide and rotation conventions, angle scaling, and removal of clipping are
unvalidated MODEL_ASSUMPTION policies. No sequence-dependent physiology or
continuity is inferred. Costs are additive; the order does not change totals.

Keep separate comparison identities and score populations. Do not substitute
these costs for unknown evidence-grounded observations, and do not label them
as measured grip changes or fatigue. This initial module is not yet wired into
the product selection/search/Library UI. Before activation implement a versioned
profile and use identical semantics in candidate comparison, search archive,
continuous/isolated views, serialization, guide and backup validation.

The detailed evidence-grounded model still needs a separately versioned
extension: inventory all 54 tokens, documented techniques and context,
entry/exit contact and availability, explicit grip transitions, wrist/hand
drives, preparation and rotation plans. Use declared hypothetical execution
policies when a modeled path can be specified, retain unknown fields where
not established, and do not claim inferred values are measured. Track complete
objective-vector coverage separately from source-supported coverage and accuracy.
Preserve the frozen benchmark and canonical semantics.
