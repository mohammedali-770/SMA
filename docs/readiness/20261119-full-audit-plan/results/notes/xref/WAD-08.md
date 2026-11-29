# WAD-08 cross-references

- **Console API layer (`src/lib/api.ts:1101-1104`, `updateSettings`)**: the write is
  `update(patch).eq('id', true)` and checks `error` only. A row filtered out by the
  `app_settings_admin_update` policy returns no error and zero rows, so the Support
  save and the debounced loyalty and brand writes report success on a filtered write
  (F-WAD-08-009). Not executed: the local cluster was down.
- **Console state (`src/context/AppContext.tsx:320-342,1252-1273`)**: brand and loyalty
  edits update local state, then a 600 ms debounced patch; on failure there is no
  revert and no re-read except for the four expiry schedule keys. Any package that
  reviews `AppContext` should read F-WAD-08-001 for what that means for the loyalty
  fields.
- **`src/components/admin/view/orders/LiveOrdersPanel.tsx:219`**:
  `vatPercentage={brandSettings?.vatPercentage || 15}` turns a deliberately set 0%
  into 15 for the receipt fallback. It only matters for an order with no stored
  `vatAmount` (`OrderReceiptModal.tsx:88`), which production rows always have, so
  low. Owner package should confirm.
- **`src/lib/numericField.ts` and `NumericCommitField.tsx`**: the correct pattern
  exists and is used for VAT only. The six loyalty inputs in `SettingsPanel.tsx`
  still use the pattern the header of `numericField.ts` describes as the defect.
  `BranchPoliciesPanel` is a consumer of the same module; other numeric admin
  inputs elsewhere should be grepped for `parseFloat(... ) || 0`.
- **`StaffAccessPanel.test.tsx` and the vitest environment**: collection fails here with
  `Cannot find module 'expo/tsconfig.base/tsconfig.json'` because the web `src/` import
  graph (`design-system/ui/Text` to `design-system/generated/tokens.ts`, and
  `src/lib/observability/index.ts`) reaches `apps/mobile/src/...`, and `expo` is not
  installed in the root `node_modules`. Any test that imports a design-system
  component will fail the same way on a checkout without the mobile install. CI is
  expected to install it (not checked).
- **Payments tab and `payment-initiate`**: F-WAD-08-004 depends on
  `PAYMENT_ALLOW_TEST_CHECKOUT` (`supabase/functions/_shared/paymentTestCheckout.ts`),
  which the console cannot read. The payments packages (X03) hold the live-state question.
