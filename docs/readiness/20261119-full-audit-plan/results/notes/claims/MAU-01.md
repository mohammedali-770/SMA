# MAU-01 claims register

| Claim | Where | Checked against | Result |
| --- | --- | --- | --- |
| Header back hidden and gestures off once locked | `DeleteAccountScreen.tsx:69-71`; `accountDeletion.ts:71-77` | `app/_layout.tsx:42`, `DeleteAccountScreen.tsx:169` | false for gestures (F-MAU-01-001) |
| The app never performs the deletion; it enqueues server-side | `DeleteAccountScreen.tsx:9-10` | `services/api.ts` accountDeletion; `account-delete-request/index.ts:131` | true |
| Sign-out happens only after the request is accepted | `DeleteAccountScreen.tsx:10-11,147` | `finish` reached only from success and pending cards | true |
| No raw backend error is ever shown | `DeleteAccountScreen.tsx:11-12`; `accountDeletion.ts:4-6` | every `setError` uses a `t()` key | true |
| Offline failures show a friendly offline message | `accountDeletion.ts:60-64`; `DeleteAccountScreen.tsx:108-110` | functions-js fetch error text, probe | false for Edge Function calls (F-MAU-01-003) |
| Password fallback is offered only when possible | `accountDeletion.ts:89-93`; `DeleteAccountScreen.tsx:95-96` | `DeleteAccountScreen.tsx:109,269-276` | false (F-MAU-01-002) |
| Support phone is mono and always LTR | `DeleteAccountScreen.tsx:383` | `Text.tsx:29,65` | false (F-MAU-01-006) |
| OTP field is mono, wide tracking, centred | `DeleteAccountScreen.tsx:250-251` | `Field.tsx:58,93`; `codeInput` style | true |
| Account deletion still deactivates the device | `CLAUDE.md` §7; `ProfileScreen.tsx:40` | `DeleteAccountScreen.tsx:149` | true |
| Only a confirmed false flag hides the login form | `loginAvailability.ts:12-18` | `LoginScreen.tsx:69`, `classifyLoginFlag` | true |
| Only a successful send advances to the code step | `PhoneOtpLogin.tsx:74-78`; `loginAvailability.ts:78-84` | `api.auth.signInWithPhone` throws on `error` | true |
| Return path used only through the allow-list | `PhoneOtpLogin.tsx:43-47`; `LoginScreen.tsx:23-26` | `PhoneOtpLogin.tsx:112`; `returnPath.ts:54-82` | true |
| Inactive legal rows are hidden by RLS and shown as not available | `LegalDocScreen.tsx:2-3` | `legal_documents_select_public` `using (is_active)`; client `doc.is_active` check | true |
