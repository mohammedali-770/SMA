# Cross-references from DOC-04

- docs/SUPABASE_API_KEYS.md:7 and :269 call the step 9 cleanup "not merged". docs/DEPLOY.md:123-126 treats step 9 as done, and src/lib/supabaseKey.ts:5-12 already has the fallback removed (git log shows #487 then #488). The owner of that document should check its header. Not a finding of this package.
- docs/DEPLOY.md:3 header dates lag later edits (sections 5, 9, 12).
- The gate scripts (audit-gate, audit-web-high, audit-mobile-high, bundle-forbidden-libs, check-workflow-pins) belong to SCR packages; they were read here only to check the document's claims.
- npm audit today reports no picomatch advisory, so both gates pass through the "exception list is now unused" branch (audit-gate.mjs:102-114).
