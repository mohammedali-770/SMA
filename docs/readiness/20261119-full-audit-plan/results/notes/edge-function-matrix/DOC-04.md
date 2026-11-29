# Edge Function rows from docs/DEPLOY.md section 12, checked against supabase/config.toml

| Function                  | verify_jwt per document | verify_jwt in config.toml | Caller per document                     | Source check                                           |
| ------------------------- | ----------------------- | ------------------------- | --------------------------------------- | ------------------------------------------------------ |
| payment-initiate          | true                    | true (line 23)            | signed-in customer                      | not read here                                          |
| payment-verify            | true                    | true (line 94)            | signed-in customer                      | not read here                                          |
| payment-webhook           | false                   | false (line 30)           | webhook secret token                    | not read here                                          |
| payment-return            | false                   | false (line 100)          | browser return                          | not read here                                          |
| payment-refund            | false                   | false (line 107)          | refund_trigger_secret from the cron job | payment-refund/index.ts:66 reads refund_trigger_secret |
| payment-test-config       | true                    | true (line 112)           | admin at AAL2                           | payment-test-config/index.ts:71 calls the is_admin RPC |
| payment-admin-test-return | false                   | false (line 118)          | browser return                          | not read here                                          |
