import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * A source-shape tripwire for the payment Edge Functions, and honest about being
 * one: the same idiom as `adminAuthWiring.test.ts`. The handlers call
 * `Deno.serve` and import Deno-only modules, so Vitest cannot load them. The
 * pure decisions they call are tested behaviourally in `moyasar.test.ts` and
 * `moyasarRefund.test.ts`.
 *
 * What only a structural check can pin is the SHAPE of each handler: which
 * provider it will talk to, what it answers when the configuration names any
 * other, and the order in which the money path decides things. Moyasar became
 * the only payment provider on 2026-11-11 (owner decision). These assertions
 * make a second provider, or a quiet reordering of the money path, a deliberate
 * edit of this file rather than a side effect of some other change.
 */

const PAYMENT_FUNCTIONS = [
  'payment-initiate',
  'payment-verify',
  'payment-webhook',
  'payment-refund',
  'payment-test-config',
] as const;

function source(fn: string): string {
  return readFileSync(new URL(`../${fn}/index.ts`, import.meta.url), 'utf8');
}

/**
 * The same source with comments removed. These files explain, in prose, the Tap
 * code they replaced, and an assertion that a call is gone would otherwise match
 * the explanation of its removal.
 */
function code(fn: string): string {
  return stripComments(source(fn));
}

function stripComments(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .filter((line) => !/^\s*\/\//.test(line))
    .join('\n');
}

/** Every deployable source file under supabase/functions, keyed by its path there. */
function functionSources(): Map<string, string> {
  const root = new URL('../', import.meta.url);
  const out = new Map<string, string>();
  const walk = (dir: URL, prefix: string) => {
    for (const name of readdirSync(dir)) {
      const at = new URL(name, dir);
      if (statSync(at).isDirectory()) {
        if (name !== '__fixtures__') walk(new URL(`${name}/`, dir), `${prefix}${name}/`);
      } else if (name.endsWith('.ts') && !name.endsWith('.test.ts')) {
        out.set(`${prefix}${name}`, readFileSync(at, 'utf8'));
      }
    }
  };
  walk(root, '');
  return out;
}

/** One top-level declaration, from its first line up to the next one. */
function fnBody(src: string, declaration: string): string {
  const start = src.indexOf(declaration);
  expect(start, declaration).toBeGreaterThan(-1);
  const rest = src.slice(start + declaration.length);
  const next = rest.search(/\n(?:async function |function |const |Deno\.serve\()/);
  return declaration + (next === -1 ? rest : rest.slice(0, next));
}

/** From `from` up to `to`: one exported function, whose signature may hold braces. */
function section(src: string, from: string, to: string): string {
  const start = src.indexOf(from);
  const end = src.indexOf(to, start + from.length);
  expect(start, from).toBeGreaterThan(-1);
  expect(end, to).toBeGreaterThan(start);
  return src.slice(start, end);
}

/** From `marker` to the brace that closes the block it opens. */
function block(src: string, marker: string): string {
  const start = src.indexOf(marker);
  expect(start, marker).toBeGreaterThan(-1);
  let depth = 0;
  for (let i = src.indexOf('{', start); i < src.length; i += 1) {
    if (src[i] === '{') depth += 1;
    if (src[i] === '}') depth -= 1;
    if (depth === 0) return src.slice(start, i + 1);
  }
  throw new Error(`unbalanced block after ${marker}`);
}

function count(src: string, needle: string | RegExp): number {
  if (typeof needle === 'string') return src.split(needle).length - 1;
  return (src.match(new RegExp(needle.source, 'g')) ?? []).length;
}

describe('payment functions talk to Moyasar only', () => {
  it.each(PAYMENT_FUNCTIONS)('%s imports no Tap or Geidea module', (fn) => {
    expect(code(fn)).not.toMatch(/_shared\/(?:tap|tapVerify|tapRefund|geidea)\.ts/);
  });

  it.each(PAYMENT_FUNCTIONS)('%s calls no Tap or Geidea API', (fn) => {
    const src = code(fn);
    expect(src).not.toMatch(/api\.tap\.company|geidea/i);
    expect(src).not.toMatch(/resolveTapConfig|validateAndConfirmTapCharge|retrieveTapCharge/);
  });
});

// Moyasar LIVE refuses a secret-key call from any address not on the
// account's Allowed IPs list, and Supabase Edge Functions have no static
// outbound IP, so every call has to be able to go through MOYASAR_PROXY_URL.
// One call that bypasses moyasarFetch would work in TEST and fail in LIVE.
describe('every Moyasar request goes through moyasarFetch', () => {
  const ENDPOINT =
    /MOYASAR_API_BASE|api\.moyasar\.com|moyasarPaymentUrl\(|moyasarRefundUrl\(|MOYASAR_INVOICES/;
  const RAW_FETCH = /(?<![\w$.])fetch\s*\(|\b(?:globalThis|self|window)\s*\.\s*fetch\b/;
  const sources = functionSources();

  it('leaves no raw fetch in any file that names a Moyasar endpoint', () => {
    const naming = [...sources].filter(([, src]) => ENDPOINT.test(stripComments(src)));
    expect(naming.map(([path]) => path).sort()).toEqual([
      '_shared/moyasar.ts',
      '_shared/moyasarRefund.ts',
      '_shared/moyasarVerify.ts',
      'payment-initiate/index.ts',
      'payment-refund/index.ts',
      'payment-test-config/index.ts',
    ]);
    for (const [path, src] of naming) expect(stripComments(src), path).not.toMatch(RAW_FETCH);
  });

  it('sends each call site through the helper', () => {
    const calls = (path: string) => count(stripComments(sources.get(path) ?? ''), 'moyasarFetch(');
    expect(calls('_shared/moyasarVerify.ts')).toBe(1); // every invoice and payment GET, the list, the invoice cancel
    expect(calls('payment-initiate/index.ts')).toBe(1); // invoice create
    expect(calls('payment-refund/index.ts')).toBe(2); // reconcile GET, refund POST
    expect(calls('payment-test-config/index.ts')).toBe(2); // test_connection, test_checkout
    // The webhook's re-fetch is retrieveMoyasarPayment, so it fetches nothing itself.
    expect(code('payment-webhook')).not.toMatch(RAW_FETCH);
  });

  it('keeps the only raw fetch inside moyasarHttp.ts', () => {
    const http = stripComments(sources.get('_shared/moyasarHttp.ts') ?? '');
    expect(count(http, RAW_FETCH)).toBe(2); // direct, and through the proxy client
    expect(http).toContain('res = await fetch(input, { ...init, client });');
  });

  it('reports a failed GET as a value instead of throwing it at the caller', () => {
    const verify = stripComments(sources.get('_shared/moyasarVerify.ts') ?? '');
    const get = block(verify, 'async function moyasarRequest(');
    expect(get).toMatch(/\} catch \(e\) \{[\s\S]*return \{ ok: false, status: 0, body: \{\} \};/);
    expect(
      section(verify, 'export async function verifyMoyasarAttempt(', 'export interface InvoiceLookupResult'),
    ).toContain(
      'isMoyasarIpNotAllowed(retrieved.status, retrieved.body) ? { reason: MOYASAR_IP_NOT_ALLOWED } : {}',
    );
  });
});

// An administrator told "the key was rejected" goes and replaces a key that is
// fine. Every admin action that reaches Moyasar names the Allowed IPs refusal.
describe('payment-test-config names an Allowed IPs refusal', () => {
  const src = code('payment-test-config');

  it("tells test_connection's refused address apart from a rejected key", () => {
    const named = src.indexOf(
      'if (isMoyasarIpNotAllowed(resp.status, refusal)) return json({ ok: false, message: ipNotAllowedMessage(mode) }, 200);',
    );
    expect(named).toBeGreaterThan(-1);
    expect(named).toBeLessThan(src.indexOf('secret key was rejected by Moyasar (unauthorized).'));
  });

  it('says it in every action that calls Moyasar', () => {
    expect(src).toContain('if (result.reason === MOYASAR_IP_NOT_ALLOWED) {'); // verify_order
    expect(count(src, 'isMoyasarIpNotAllowed(resp.status, result)')).toBe(1); // test_checkout
    expect(count(src, 'isMoyasarIpNotAllowed(retrieved.status, retrieved.body)')).toBe(1); // test_checkout_result
    expect(count(src, 'ipNotAllowedMessage(')).toBe(5); // the four, plus its definition
  });

  it('reports an unusable MOYASAR_PROXY_URL instead of a generic network error', () => {
    expect(src).toContain('return e instanceof MoyasarProxyError ? e.message : ');
    expect(count(src, 'message: unreachableMessage(e)')).toBe(2);
  });
});

describe('payment-initiate', () => {
  const src = code('payment-initiate');
  const handler = fnBody(src, 'Deno.serve(');

  it('answers {status: disabled} for a provider other than Moyasar, in both flows', () => {
    for (const fn of ['async function initiateMoyasar(', 'async function initiateMoyasarForSession(']) {
      expect(fnBody(src, fn)).toContain(
        "if (m.reason === 'disabled' || m.reason === 'not_moyasar') return json({ status: 'disabled' }, 200);",
      );
    }
    // A missing payment row gets the same answer instead of a null dereference.
    expect(count(handler, /if \(!cfg0?\) return json\(\{ status: 'disabled' \}, 200\);/)).toBe(2);
    expect(src).not.toContain('Online payment is not enabled');
  });

  it('sends every configuration down the Moyasar path, choosing nothing by provider name', () => {
    expect(handler).toContain(
      'return await initiateMoyasarForSession(admin0, supaUser, sessionId, cfg0, lang);',
    );
    expect(handler).toContain('return await initiateMoyasar(admin, order, cfg, lang);');
    expect(handler).not.toMatch(/providerName|sessionProvider/);
    expect(src).not.toMatch(/guardCrossProviderAttempt|decideCrossProviderAttempt|provider_switched/);
  });

  it('keeps the ownership gate ahead of any service-role work in the session flow', () => {
    const gate = handler.indexOf("if (!owned) return json({ error: 'Checkout session not found', code: 'session_not_found' }, 404);");
    expect(gate).toBeGreaterThan(-1);
    expect(handler.indexOf('adminClient()')).toBeGreaterThan(gate);
  });

  // Since 20261012120000 begin_payment_attempt refuses a cancelled order
  // (P0001 'Order is cancelled'), which is how the three cancelled July online
  // orders stay unpayable once the gateway is live (OWNER_ACTIONS §47.13). The
  // order flow must answer that refusal with a 400, never a 500, and must not
  // reach the invoice create, so no deploy is needed for the fix to hold.
  it('answers a refused begin_payment_attempt with a 400, before any invoice exists', () => {
    const body = fnBody(src, 'async function initiateMoyasar(');
    const begin = body.indexOf("admin.rpc('begin_payment_attempt'");
    const refused = body.indexOf('if (beginErr) {', begin);
    const answer = body.indexOf("return json({ error: 'Could not start the payment. Please try again.' }, 400);", refused);
    const invoice = body.indexOf('createMoyasarInvoice(');
    expect(begin).toBeGreaterThan(-1);
    expect(refused).toBeGreaterThan(begin);
    expect(answer).toBeGreaterThan(refused);
    expect(invoice).toBeGreaterThan(answer);
    expect(body.slice(refused, answer)).not.toMatch(/moyasarFetch|createMoyasarInvoice|status: 500|, 500\)/);
  });

  // The native app reaches customers only through an EAS build, so these keys
  // are a contract with every installed copy: status, orderId, checkoutUrl,
  // needsVerify, mode and checkoutSessionId (CheckoutScreen.tsx reads them).
  it('keeps the response keys the shipped app reads', () => {
    expect(src).toContain("return json({ status: 'already_paid', orderId }, 200);");
    expect(src).toContain("return json({ status: 'already_paid', orderId: session.order_id }, 200);");
    expect(src).toContain("provider: 'moyasar', mode: m.mode, invoiceId, checkoutUrl,");
    expect(src).toContain("...(outcome === 'pending' ? {} : { needsVerify: true }),");
    expect(src).toContain('checkoutUrl, checkoutSessionId: session.id,');
    expect(src).toContain('extra: { checkoutSessionId: session.id },');
  });
});

// The app opens whatever URL payment-initiate returns, in a WebView or the
// system browser. A created, reconciled or reused attempt all hand one out, so
// each goes through customerCheckoutUrl, which allows only https on Moyasar's
// domain and sets the page's language.
describe('payment-initiate hands the app only a Moyasar checkout URL', () => {
  const src = code('payment-initiate');
  const handler = fnBody(src, 'Deno.serve(');
  const create = fnBody(src, 'async function createMoyasarInvoice(');

  it('checks the created or reconciled invoice URL before storing anything', () => {
    const check = create.indexOf('const checkoutUrl = customerCheckoutUrl(invoiceUrl, params.lang);');
    expect(check).toBeGreaterThan(-1);
    expect(check).toBeLessThan(create.indexOf('provider_checkout_ref: invoiceId,'));
    const refused = block(create, 'if (!checkoutUrl) {');
    expect(refused).toContain("status: 'failed', failure_code: 'checkout_url_rejected'");
    expect(refused).toContain("return refuseCheckoutUrl(invoiceUrl, 'created');");
    // The reconcile path adopts an invoice through the same function.
    expect(count(create, 'return await persistAndReturn(')).toBe(3);
  });

  it('checks a reused URL too, and never hands out a stored one as it is', () => {
    for (const fn of ['async function initiateMoyasar(', 'async function initiateMoyasarForSession(']) {
      const reuse = block(
        fnBody(src, fn),
        'if (attempt.reused && attempt.checkout_url && attempt.provider_checkout_ref) {',
      );
      expect(reuse, fn).toContain('const checkoutUrl = customerCheckoutUrl(attempt.checkout_url, lang);');
      expect(reuse, fn).toContain(
        "if (!checkoutUrl) return refuseCheckoutUrl(attempt.checkout_url, 'reused');",
      );
    }
    // The stored invoice a losing concurrent start answers with (F-EFP-07-001)
    // goes through the same check.
    const stored = section(src, 'const answerWithStoredInvoice = async (', 'if (attempt.reused === true && !attempt.provider_checkout_ref) {');
    expect(stored).toContain('const checkoutUrl = customerCheckoutUrl(row.checkout_url, params.lang);');
    expect(stored).toContain("if (!checkoutUrl) return refuseCheckoutUrl(row.checkout_url, 'reused');");
    expect(src).not.toMatch(/checkoutUrl: (?:attempt\.checkout_url|row\.checkout_url|invoiceUrl|String\()/);
    expect(count(src, 'customerCheckoutUrl(')).toBe(4);
  });

  it('fails closed with a 502 and one log line naming only the scheme and host', () => {
    const refuse = fnBody(src, 'function refuseCheckoutUrl(');
    expect(refuse).toContain(
      "return json({ error: 'Could not start the payment. Please try again.' }, 502);",
    );
    expect(count(refuse, 'console.')).toBe(1);
    expect(refuse).toMatch(
      /console\.error\(JSON\.stringify\(\{ event: 'payment_initiate_refused', reason: 'checkout_url_rejected', attempt, scheme, host \}\)\)/,
    );
  });

  it("takes the page's language from the request, defaulting to English", () => {
    expect(handler).toContain("const lang: CheckoutLanguage = body.language === 'ar' ? 'ar' : 'en';");
    expect(handler).toContain(
      'return await initiateMoyasarForSession(admin0, supaUser, sessionId, cfg0, lang);',
    );
    expect(handler).toContain('return await initiateMoyasar(admin, order, cfg, lang);');
    expect(count(src, '    lang,\n  });')).toBe(2);
  });
});

// A TEST-mode payment must never pay for a real customer's order. Moyasar's
// published test cards settle a test invoice through exactly the path a live
// one takes, so with online payment on in TEST mode they would confirm a real
// order and send it to the kitchen. Customer checkout is refused twice: on the
// configured mode before an attempt is opened, and on the attempt's STORED mode
// after begin_*_attempt, because a reused attempt can predate a switch to live.
//
// Updated deliberately 2026-11-18 (owner request): both checks now give way to
// the testing-phase switch PAYMENT_ALLOW_TEST_CHECKOUT, and to nothing else. The
// refusal with the switch off, and its exact values, are driven through the real
// handler in paymentTestCheckout.test.ts; this pins where the checks sit.
describe('payment-initiate refuses customer checkout in TEST mode', () => {
  const src = code('payment-initiate');
  const flows = [
    { flow: 'order', fn: 'async function initiateMoyasar(', begin: "admin.rpc('begin_payment_attempt'" },
    {
      flow: 'session',
      fn: 'async function initiateMoyasarForSession(',
      begin: "admin.rpc('begin_session_attempt'",
    },
  ] as const;

  it.each(flows)(
    '$flow flow: checks the configured mode before an attempt is opened',
    ({ flow, fn, begin }) => {
      const body = fnBody(src, fn);
      // Updated deliberately 2026-11-22 (F-EFP-05-001): the switch is asked for
      // the customer who owns the row, read before the check.
      const table = flow === 'order' ? 'orders' : 'checkout_sessions';
      const owner = body.indexOf(`testCustomer = await owningCustomerId(admin, '${table}', `);
      const check = body.indexOf(
        `if (!allowTestModeCheckout(testCustomer)) return refuseTestModeCheckout('${flow}', 'configured');`,
      );
      expect(block(body, "if (m.mode !== 'live') {")).toContain(
        `if (!allowTestModeCheckout(testCustomer)) return refuseTestModeCheckout('${flow}', 'configured');`,
      );
      expect(owner).toBeGreaterThan(body.indexOf('const m = resolveMoyasarConfig('));
      expect(check).toBeGreaterThan(owner);
      expect(check).toBeLessThan(body.indexOf(begin));
    },
  );

  it.each(flows)(
    "$flow flow: checks the attempt's stored mode before any invoice is handed out",
    ({ flow, fn, begin }) => {
      const body = fnBody(src, fn);
      const check = body.indexOf(
        `if (!testAttemptAllowed(m.mode, attempt.mode, testCustomer)) return refuseTestModeCheckout('${flow}', 'attempt');`,
      );
      expect(block(body, "if (attempt.mode !== 'live') {")).toContain(
        `if (!testAttemptAllowed(m.mode, attempt.mode, testCustomer)) return refuseTestModeCheckout('${flow}', 'attempt');`,
      );
      expect(check).toBeGreaterThan(body.indexOf(begin));
      expect(check).toBeLessThan(
        body.indexOf('if (attempt.reused && attempt.checkout_url && attempt.provider_checkout_ref)'),
      );
      expect(check).toBeLessThan(body.indexOf('return await createMoyasarInvoice('));
    },
  );

  it('answers {status: disabled, reason: test_mode} and writes one JSON log line', () => {
    const refusal = fnBody(src, 'function refuseTestModeCheckout(');
    expect(refusal).toContain("return json({ status: 'disabled', reason: 'test_mode' }, 200);");
    expect(count(refusal, 'console.')).toBe(1);
    expect(refusal).toMatch(/console\.warn\(JSON\.stringify\(\{[^}]*reason: 'test_mode'/);
  });

  // Updated deliberately 2026-11-22 (F-EFP-05-001): the switch alone admitted
  // every customer. It now needs the row owner to be on the allowlist.
  it('the exception is the switch plus the allowlist, and only while the gateway is configured in TEST', () => {
    expect(fnBody(src, 'function testAttemptAllowed(')).toContain(
      "return attemptMode === 'test' && configuredMode === 'test' && allowTestModeCheckout(customerId);",
    );
    expect(count(src, 'allowTestModeCheckout(')).toBe(3);
    expect(count(src, 'allowTestModeCheckout(testCustomer)')).toBe(2);
    expect(count(src, 'testAttemptAllowed(m.mode, attempt.mode, testCustomer)')).toBe(2);
    expect(fnBody(src, 'async function owningCustomerId(')).toContain(
      "await admin.from(table).select('customer_id').eq('id', id).maybeSingle();",
    );
    expect(src).toContain(
      "import { allowTestModeCheckout, logTestModeAllowed } from '../_shared/paymentTestCheckout.ts';",
    );
    const helper = stripComments(
      readFileSync(new URL('./paymentTestCheckout.ts', import.meta.url), 'utf8'),
    );
    expect(helper).toContain("if (Deno.env.get(PAYMENT_ALLOW_TEST_CHECKOUT_ENV) !== 'true') return false;");
    expect(helper).toContain(
      'return testCheckoutCustomerIds(Deno.env.get(PAYMENT_TEST_CHECKOUT_CUSTOMER_IDS_ENV)).has(id);',
    );
    expect(helper).toContain(
      "export const PAYMENT_TEST_CHECKOUT_CUSTOMER_IDS_ENV = 'PAYMENT_TEST_CHECKOUT_CUSTOMER_IDS';",
    );
    expect(helper).toContain("export const PAYMENT_ALLOW_TEST_CHECKOUT_ENV = 'PAYMENT_ALLOW_TEST_CHECKOUT';");
  });

  it('leaves no path to an invoice around the two checks', () => {
    expect(count(src, 'await createMoyasarInvoice(')).toBe(2);
    expect(count(src, "admin.rpc('begin_payment_attempt'")).toBe(1);
    expect(count(src, "admin.rpc('begin_session_attempt'")).toBe(1);
  });

  // Sandbox testing is the console's admin test, which never touches an order.
  it('leaves the admin sandbox test working in TEST mode', () => {
    const admin = code('payment-test-config');
    expect(admin).toContain(
      "if (mode !== 'test') return json({ ok: false, message: 'Admin test checkout is only available in TEST mode.' }, 200);",
    );
    expect(admin).toContain("resolveMoyasarConfig(true, 'moyasar', pub, sec, 'test')");
    expect(admin).not.toMatch(/refuseTestModeCheckout|payment-initiate/);
  });
});

// Moyasar's sandbox settles a test invoice exactly as live settles a real one,
// so the binding matches and a published test card could mark a real order
// paid. payment-initiate refuses to open such an attempt; this is the second
// line, in the one function every confirmation passes through.
describe('a TEST-mode attempt never confirms an order', () => {
  const verify = stripComments(readFileSync(new URL('./moyasarVerify.ts', import.meta.url), 'utf8'));
  const confirm = section(
    verify,
    'export async function validateAndConfirmMoyasarPayment(',
    'export async function verifyMoyasarAttempt(',
  );
  const paid = block(confirm, "if (outcome === 'paid' && allMatch) {");

  // Updated deliberately with the C1 fix (2026-11-12): the stamp moved into
  // stampPaymentRef, which BOTH flows now call, so the refusal is pinned ahead
  // of each call to it rather than ahead of an inline update.
  it('refuses before the payment id is stamped and before either confirmation RPC', () => {
    const refusal = paid.indexOf("if (attempt.mode !== 'live') {");
    expect(refusal).toBeGreaterThan(-1);
    for (const step of [
      'await stampPaymentRef(admin, attempt.id, paymentId)',
      "admin.rpc('finalize_checkout_session'",
      "admin.rpc('confirm_order_payment'",
      'triggerLazywaitSyncOnce(admin)',
    ]) {
      expect(paid.indexOf(step), step).toBeGreaterThan(refusal);
    }
    expect(count(paid, 'await stampPaymentRef(admin, attempt.id, paymentId)')).toBe(2);
    expect(block(verify, 'async function stampPaymentRef(')).toContain(
      '.update({ provider_ref: paymentId })',
    );
    // Updated deliberately 2026-11-18: the refusal now sits inside the
    // testing-phase exception, and only the exact switch opens it. And
    // 2026-11-22 (F-EFP-05-001): only for the attempt's owner, if listed.
    const testBlock = block(paid, "if (attempt.mode !== 'live') {");
    expect(testBlock).toContain("const owner = attempt.mode === 'test' ? await attemptOwnerId(admin, attempt) : null;");
    const refused = block(testBlock, "if (!(attempt.mode === 'test' && allowTestModeCheckout(owner))) {");
    expect(count(verify, 'allowTestModeCheckout(')).toBe(1);
    expect(refused).toContain("return { outcome: 'failed', paid: false, reason: 'test_mode_attempt' };");
    expect(refused).toContain("status: 'failed', failure_code: 'test_mode_attempt',");
    expect(count(refused, 'console.')).toBe(1);
    expect(refused).not.toMatch(/\.rpc\(/);
  });

  it('leaves no second way to a confirmation', () => {
    expect(count(verify, "admin.rpc('finalize_checkout_session'")).toBe(1);
    expect(count(verify, "admin.rpc('confirm_order_payment'")).toBe(1);
    for (const fn of ['payment-verify', 'payment-webhook', 'payment-test-config']) {
      expect(code(fn), fn).not.toMatch(/confirm_order_payment|finalize_checkout_session/);
    }
  });

  it('never reports the refusal as a success', () => {
    expect(
      section(verify, 'export async function verifyMoyasarAttempt(', 'export interface InvoiceLookupResult'),
    ).toContain('messageKey: confirmMessageKey(payment.status, result.paid)');
    expect(code('payment-test-config')).toContain("if (result.reason === 'test_mode_attempt') {");
  });

  // The admin sandbox test is a separate path, and must keep working in TEST.
  it('leaves the admin sandbox result path alone', () => {
    const result = block(code('payment-test-config'), "if (payload.action === 'test_checkout_result') {");
    expect(result).toContain('retrieveMoyasarInvoice(m.secretKey, invoiceId)');
    expect(result).toContain('if (!isAdminTestInvoice(invoice))');
    expect(result).not.toMatch(/verifyMoyasarAttempt|validateAndConfirm/);
  });
});

// An expired or cancelled invoice with nothing settled can never be paid. Read
// as 'pending', it kept the app resuming a dead page and refusing every new
// order, cash included, because recovery runs before either branch.
describe('verifyMoyasarAttempt closes an invoice Moyasar has closed', () => {
  const verify = stripComments(readFileSync(new URL('./moyasarVerify.ts', import.meta.url), 'utf8'));
  const fn = section(
    verify,
    'export async function verifyMoyasarAttempt(',
    'export interface InvoiceLookupResult',
  );

  it('decides it once the invoice is read, before the "not paid yet" answer and any confirmation', () => {
    const decided = fn.indexOf('const closed = closedInvoiceOutcome(invoice);');
    expect(decided).toBeGreaterThan(fn.indexOf('if (!retrieved.ok) {'));
    expect(decided).toBeLessThan(
      fn.indexOf('const payment = selectInvoicePayment(invoice, attempt.provider_ref);'),
    );
    expect(decided).toBeLessThan(
      fn.indexOf('await validateAndConfirmMoyasarPayment(admin, attempt, payment)'),
    );
  });

  it('closes the attempt, never a paid one, and answers with the closed outcome', () => {
    const closed = block(fn, 'if (closed) {');
    expect(closed).toContain("status: 'failed', failure_code: closed.failureCode,");
    expect(closed).toContain(".eq('id', attempt.id).neq('status', 'paid')");
    expect(closed).toContain(
      'return { outcome: closed.outcome, paid: false, messageKey: closed.messageKey };',
    );
    expect(closed).not.toMatch(/\.rpc\(/);
  });
});

describe('payment-verify', () => {
  const src = code('payment-verify');

  // Updated deliberately with the C3/C4 fix (2026-11-12): verifyMoyasarOrder
  // now also takes the user's client, and the session flow passes the attempt
  // it already read. The guard is still ahead of each call.
  // Updated deliberately again (2026-11-12, second round): the session flow
  // now composes an answer before asking the older invoices, so its guard is a
  // conditional rather than an early return; the older-invoice pass has its
  // own guard ahead of its loop.
  it('guards a missing payment row explicitly instead of asserting it away', () => {
    expect(src).not.toContain('cfg!');
    const orderFlow = fnBody(src, 'Deno.serve(');
    const guard = orderFlow.indexOf("if (!cfg) return json({ status: 'pending' }, 200);");
    expect(guard).toBeGreaterThan(-1);
    expect(
      orderFlow.indexOf('return await verifyMoyasarOrder(supaUser, admin, cfg, orderId);'),
    ).toBeGreaterThan(guard);

    const sessionFlow = fnBody(src, 'async function sessionVerifyAnswer(');
    expect(sessionFlow).toContain(
      "primary = cfg\n      ? await verifyMoyasarSession(supaUser, admin, cfg, sessionId, latest.rec)\n      : { status: 'pending' };",
    );
    const older = fnBody(src, 'async function askOlderInvoices(');
    const olderGuard = older.indexOf('if (!cfg) return null;');
    expect(olderGuard).toBeGreaterThan(-1);
    expect(older.indexOf('for (const rec of recs) {')).toBeGreaterThan(olderGuard);
    // After the loop, and before a terminal answer is allowed to stand, the
    // session is read once more: a pass above may have just created its order.
    const loop = older.indexOf('for (const rec of recs) {');
    const reread = older.indexOf("if (s3?.order_id) return { status: 'paid', orderId: s3.order_id };");
    expect(reread).toBeGreaterThan(loop);
    expect(older.indexOf("if (s3Err) return { status: 'pending' };")).toBeGreaterThan(loop);
    expect(older.lastIndexOf('return null;')).toBeGreaterThan(reread);
  });

  it('verifies the newest MOYASAR attempt, with the key for its stored mode', () => {
    expect(src).not.toMatch(/attemptProvider|unverifiableProvider|provider_not_configured/);
    expect(src).toContain(".eq(column, value).eq('provider', 'moyasar')");
    // Four: the order flow, the session's newest attempt, its older invoices,
    // and each open invoice a changed-cart abandon judges.
    expect(count(src, "(rec.mode as 'test' | 'live') ?? undefined,")).toBe(4);
  });
});

describe('payment-webhook', () => {
  const src = code('payment-webhook');
  const handler = fnBody(src, 'Deno.serve(');

  it('acknowledges, and acts on nothing, when the configured provider is not Moyasar', () => {
    const gate = handler.indexOf("if (providerName !== 'moyasar') return json({ status: 'ignored'");
    expect(gate).toBeGreaterThan(-1);
    expect(handler.slice(gate)).toMatch(/^[^\n]*\}, 200\);/);
    expect(handler.indexOf('handleMoyasarWebhook(')).toBeGreaterThan(gate);
  });

  it('no longer chooses a handler from the shape of the body', () => {
    expect(src).not.toMatch(/looksLikeMoyasarWebhook|safeParse|provider_not_configured/);
  });

  // Moyasar sends the verification code once and never retries it, so it is
  // recorded even while the payment row is switched off, and before anything
  // on the payment path can acknowledge it and drop it.
  it('records a webhook verification before the enabled check and the payment path', () => {
    const verification = handler.indexOf(
      'if (evt.type === WEBHOOK_VERIFICATION_TYPE) return await recordWebhookVerification(admin, cfg, evt);',
    );
    expect(verification).toBeGreaterThan(handler.indexOf("if (providerName !== 'moyasar')"));
    expect(verification).toBeLessThan(handler.indexOf('if (!cfg.enabled) return await answerUnprocessable('));
    expect(count(handler, 'cfg.enabled')).toBe(1);
    expect(verification).toBeLessThan(
      handler.indexOf('return await handleMoyasarWebhook(admin, cfg, rawBody);'),
    );
  });

  it('answers 401 and writes nothing on a token mismatch, and never touches a payment', () => {
    const v = fnBody(src, 'async function recordWebhookVerification(');
    const check = v.indexOf('if (!matchesAnyWebhookSecret(evt.secretToken, cfg.secretConfig)) {');
    const insert = v.indexOf(".from('integration_sync_logs').insert(webhookVerificationLogRow(evt))");
    expect(check).toBeGreaterThan(-1);
    expect(insert).toBeGreaterThan(check);
    expect(v.slice(check, insert)).toContain("return json({ error: 'invalid secret token' }, 401);");
    expect(count(v, '.insert(')).toBe(1);
    expect(v).toContain("return json({ status: 'acknowledged', reason: WEBHOOK_VERIFICATION_TYPE }, 200);");
    expect(v).not.toMatch(/retrieveMoyasar|validateAndConfirm|\.rpc\(|payment_records|fetch\(/);
  });

  it('keeps the verification code out of every log line and out of the response', () => {
    const v = fnBody(src, 'async function recordWebhookVerification(');
    const said = v.split('\n').filter((line) => /console\.|return json\(/.test(line));
    expect(said.length).toBeGreaterThan(2);
    for (const line of said) expect(line).not.toMatch(/verification_code|evt\.data|evt\b(?!\.secretToken)/);
  });

  it('still authenticates, filters, re-fetches and binds, in that order, before confirming', () => {
    const h = fnBody(src, 'async function handleMoyasarWebhook(');
    const steps = [
      'verifyWebhookSecretToken(evt.secretToken, m.webhookSecret)',
      'HANDLED_WEBHOOK_TYPES.has(evt.type)',
      'isAdminTestInvoice(payment)',
      'retrieveMoyasarPayment(mAttempt.secretKey, paymentId)',
      'validateAndConfirmMoyasarPayment(admin, rec, retrieved.body, { liveMode: evt.live })',
    ].map((step) => h.indexOf(step));
    for (const at of steps) expect(at).toBeGreaterThan(-1);
    expect([...steps].sort((a, b) => a - b)).toEqual(steps);
  });
});

describe('payment-refund', () => {
  const src = code('payment-refund');

  it('runs only when Moyasar is the configured provider', () => {
    expect(src).toContain("if (configuredProvider !== 'moyasar') {");
    expect(src).not.toMatch(/'tap'/);
  });

  // Releasing such a row as 'pending' re-claims and releases it on every run,
  // for ever, and nobody ever sees it. 'failed' frees the one-live-refund slot
  // and puts it in front of a person via list_failed_order_refunds().
  it('finalizes a claimed refund for any other provider as failed instead of releasing it', () => {
    const marker = "if (rowProvider !== 'moyasar') {";
    const unsupported = block(src, marker);
    expect(unsupported).toContain("admin.rpc('finalize_order_refund', {");
    expect(unsupported).toContain('p_refund_id: row.refund_id, p_claim_token: claimToken,');
    expect(unsupported).toContain("p_status: 'failed'");
    expect(unsupported).toContain("p_failure_code: 'unsupported_provider'");
    expect(unsupported).toMatch(/continue;\s*\}$/);
    // Decided straight after the claim: before a key is chosen and before
    // anything is sent anywhere.
    const at = src.indexOf(marker);
    expect(at).toBeGreaterThan(src.indexOf('if (!row) break;'));
    expect(at).toBeLessThan(src.indexOf('resolveMoyasarConfig('));
    expect(at).toBeLessThan(src.indexOf('moyasarFetch('));
    expect(src).not.toContain('provider_switched');
  });

  it('keeps the lease fence, reconcile-before-post and review parking', () => {
    expect(src).toContain("admin.rpc('claim_order_refund', {");
    const reconcileFirst = src.indexOf('if (mustReconcileBeforePost(row.attempt_count)) {');
    const post = src.indexOf('await moyasarFetch(moyasarRefundUrl(moyasarRequest.paymentId), {');
    expect(reconcileFirst).toBeGreaterThan(-1);
    expect(post).toBeGreaterThan(reconcileFirst);
    expect(src).toContain('if (needsHumanReview(verdict)) {');
    expect(src).toContain('const finalStatus = refundFinalStatus(verdict);');
    expect(src).toContain('p_status: finalStatus,');
    expect(src).toContain('const decision = decideRefundLogging(finalized, verdict.outcome);');
  });

  // Gap PG-01: one refund the worker cannot finish took every claim of a run,
  // because a refund released as 'pending' was claimed straight back.
  it('passes every refund it has claimed this run to the next claim (20261013120000)', () => {
    const claim = block(src, "admin.rpc('claim_order_refund', {");
    expect(claim).toContain('p_claim_token: claimToken,');
    expect(claim).toContain('p_exclude_refund_ids: claimedThisRun,');
    // Recorded straight after the claim, before any branch can `continue`.
    const push = src.indexOf('claimedThisRun.push(String(row.refund_id));');
    expect(push).toBeGreaterThan(src.indexOf('if (!row) break;'));
    expect(push).toBeLessThan(src.indexOf("if (rowProvider !== 'moyasar') {"));
    expect(src.match(/claimedThisRun\.push\(/g)).toHaveLength(1);
  });

  it('records why a refund is released as pending', () => {
    expect(src).toContain("const why = releaseReasonWithoutPosting('key_unavailable');");
    expect(src).toContain('const why = releaseReasonWithoutPosting(decision.reason);');
    expect(src).toContain('? pendingReleaseDetail(verdict, postHttpStatus)');
    expect(src).not.toMatch(/p_status: 'pending',\s*p_provider_ref: null, p_failure_code: null/);
  });

  it('takes its two provider-neutral helpers from the Moyasar modules', () => {
    expect(src).toMatch(/import \{[^}]*\btimingSafeEqual\b[^}]*\} from '\.\.\/_shared\/moyasar\.ts';/);
    expect(src).toMatch(
      /import \{[^}]*\bdecideRefundLogging\b[^}]*\} from '\.\.\/_shared\/moyasarRefund\.ts';/,
    );
  });
});

describe('payment-test-config', () => {
  const src = code('payment-test-config');

  it('sends every action to the Moyasar handler', () => {
    expect(fnBody(src, 'Deno.serve(')).toMatch(/\n\s*return await handleMoyasar\(admin, payload, /);
    expect(src).not.toMatch(/if \(providerName === 'moyasar'\)/);
  });

  // The handler now answers for every configuration, so a hard-coded 'moyasar'
  // would tell the console Moyasar is selected when the row says otherwise.
  // test_checkout forces 'moyasar' into the resolver to pick the TEST key, so
  // without its own check any enabled payment row would run a Moyasar invoice.
  it('runs test_checkout only when the configured provider is Moyasar', () => {
    const checkout = block(src, "if (payload.action === 'test_checkout') {");
    const gate = checkout.indexOf("if ((providerName ?? '').toLowerCase() !== 'moyasar') {");
    expect(gate).toBeGreaterThan(-1);
    expect(block(checkout, "if ((providerName ?? '').toLowerCase() !== 'moyasar') {")).toContain(
      'return json({ ok: false, message: "Set the payment provider to \'moyasar\' first." }, 200);',
    );
    expect(gate).toBeLessThan(checkout.indexOf("resolveMoyasarConfig(true, 'moyasar', pub, sec, 'test')"));
    expect(gate).toBeLessThan(checkout.indexOf('moyasarFetch('));
  });

  it('reports the configured provider in its status instead of assuming Moyasar', () => {
    expect(src).toContain("provider: (providerName ?? '').toLowerCase() || null,");
    expect(src).not.toContain("provider: 'moyasar',");
  });

  // The staff console deploys on every merge and must keep working against the
  // July bundle still live in Production as well as against this one.
  it('keeps the fields the staff console reads', () => {
    expect(src).toContain('return json({ ok: true, invoiceId, chargeId: invoiceId, checkoutUrl, mode: ');
    expect(src).toContain('const invoiceId = String(payload.invoiceId ?? payload.chargeId ??');
    expect(src).toContain("source_id: 'invoice',");
    expect(src).toContain('merchant_id_set: true,');
  });
});

// The admin sandbox invoice returns to this page (success_url AND back_url), so
// despite its old tap-admin-test-return name it was never Tap-only: deleting it
// would land the admin on a 404 after paying the test invoice.
describe('payment-admin-test-return', () => {
  // Read lazily, so a missing page fails these cases rather than the whole file.
  const page = () => source('payment-admin-test-return');
  const html = () => {
    const src = page();
    return src.slice(src.indexOf('const PAGE_HTML = `'), src.indexOf('</html>`;'));
  };

  it('is where the admin sandbox invoice sends the browser back to', () => {
    const admin = code('payment-test-config');
    expect(admin).toContain('successUrl: `${supabaseUrl}/functions/v1/payment-admin-test-return`,');
    expect(admin).toContain('backUrl: `${supabaseUrl}/functions/v1/payment-admin-test-return`,');
    expect(admin).not.toContain('tap-admin-test-return');
  });

  it('is registered with JWT verification off, under its new name only', () => {
    const config = readFileSync(new URL('../../config.toml', import.meta.url), 'utf8');
    expect(config).toMatch(/\[functions\.payment-admin-test-return\]\s*\nverify_jwt = false/);
    expect(config).not.toContain('[functions.tap-admin-test-return]');
    expect(existsSync(new URL('../tap-admin-test-return/index.ts', import.meta.url))).toBe(false);
  });

  it('marks nothing: no database client, no provider call, nothing read from the URL', () => {
    expect(code('payment-admin-test-return')).not.toMatch(
      /adminClient|userClient|supabaseClient|\.rpc\(|fetch\(|searchParams|req\.url/,
    );
  });

  it('keeps the cased content type that stops the platform serving it as plain text', () => {
    expect(page()).toContain("'Content-Type': 'text/HTML; charset=utf-8'");
    expect(page()).toContain('new TextEncoder().encode(PAGE_HTML)');
    expect(html()).toContain('<meta charset="utf-8" />');
  });

  it('names no provider, and says the same thing in both languages', () => {
    expect(html()).not.toMatch(/\btap\b|moyasar/i);
    expect(html()).toContain('Test checkout complete');
    expect(html()).toMatch(/lang="ar" dir="rtl"[\s\S]*[\u0600-\u06FF]/);
  });
});

// ---------------------------------------------------------------------------
// The 2026-11-12 review fixes (C1-C4). Their behaviour is proven by
// moyasarDuplicatePayment.test.ts, paymentInitiateGuards.test.ts and
// paymentVerifyTerminal.test.ts, which run these handlers. What only the
// source can show is pinned here.
// ---------------------------------------------------------------------------

describe("Moyasar's 1.00 SAR minimum is one number in two languages", () => {
  const sql = readFileSync(
    new URL('../../migrations/20261003120000_moyasar_only_payments.sql', import.meta.url),
    'utf8',
  );

  it('the database refuses below MOYASAR_MIN_INVOICE_MINOR_UNITS, in both attempt RPCs', async () => {
    const { MOYASAR_MIN_INVOICE_MINOR_UNITS, fromMinorUnits } = await import('./moyasar.ts');
    const major = fromMinorUnits(MOYASAR_MIN_INVOICE_MINOR_UNITS, 'SAR').toFixed(2);
    for (const v of ['v_session', 'v_order']) {
      expect(sql).toContain(
        `  if ${v}.total < ${major} then raise exception 'Order total is below the online payment minimum of ${major} SAR' using errcode = 'P0001'; end if;`,
      );
    }
  });

  it('payment-initiate refuses it before either attempt RPC, and never with a raw number', () => {
    const src = code('payment-initiate');
    for (const [fn, begin] of [
      ['async function initiateMoyasar(', "admin.rpc('begin_payment_attempt'"],
      ['async function initiateMoyasarForSession(', "admin.rpc('begin_session_attempt'"],
    ]) {
      const body = fnBody(src, fn);
      const refusal = body.indexOf('isBelowMoyasarMinimum(total, ');
      expect(refusal, fn).toBeGreaterThan(-1);
      expect(refusal, fn).toBeLessThan(body.indexOf(begin));
    }
    expect(fnBody(src, 'function refuseBelowMinimum(')).toContain(
      "return json({ status: 'disabled', reason: 'amount_below_minimum' }, 200);",
    );
    expect(src).not.toMatch(/total\s*<\s*1\b|<\s*100\b/);
  });

  it('only the unpayable SESSION is retired, and only while nothing could have paid it', () => {
    const src = code('payment-initiate');
    const retire = fnBody(src, 'async function retireUnpayableSession(');
    expect(retire).toContain(".update({ status: 'expired' })");
    expect(retire).toContain(".eq('status', 'pending_payment').is('order_id', null)");
    expect(count(src, 'await retireUnpayableSession(')).toBe(1);
    expect(fnBody(src, 'async function initiateMoyasar(')).not.toContain('retireUnpayableSession');
  });
});

describe('payment-initiate: no invoice outlives its attempt', () => {
  const create = fnBody(code('payment-initiate'), 'async function createMoyasarInvoice(');

  it("builds the invoice's expiry from the attempt's own expires_at, never a fresh Date.now() window", () => {
    expect(code('payment-initiate')).not.toContain('invoiceExpiryIso(');
    const read = create.indexOf(".select('expires_at').eq('id', attemptId).maybeSingle();");
    const derive = create.indexOf(
      'const expiresAtIso = invoiceExpiryForAttempt(Date.now(), attemptRow.expires_at, m.expiryMinutes);',
    );
    expect(read).toBeGreaterThan(-1);
    expect(derive).toBeGreaterThan(read);
    expect(derive).toBeLessThan(create.indexOf('const payload = buildInvoicePayload({'));
    expect(create).toContain('    expiresAtIso,\n  });');
  });

  it('closes only an attempt that has no invoice when too little of it is left', () => {
    expect(block(create, 'if (!expiresAtIso) {')).toContain(
      ".eq('id', attemptId).eq('status', 'initiated').is('provider_checkout_ref', null)",
    );
  });
});

describe('a payment failure no longer closes its attempt', () => {
  const verify = stripComments(readFileSync(new URL('./moyasarVerify.ts', import.meta.url), 'utf8'));
  const confirm = section(
    verify,
    'export async function validateAndConfirmMoyasarPayment(',
    'export async function verifyMoyasarAttempt(',
  );

  it('ends with a touch that changes no status, after the two branches that refuse a settled payment', () => {
    const tail = confirm.slice(confirm.indexOf("if (outcome === 'paid' && !allMatch) {"));
    const afterMismatch = tail.slice(
      tail.indexOf("return { outcome: 'mismatch', paid: false, reason: 'verification_mismatch' };"),
    );
    expect(afterMismatch).toContain('await touch({});');
    expect(afterMismatch).not.toMatch(/status: 'failed'|outcome === 'failed'|paymentFailureMessage/);
  });

  it('only an invoice Moyasar closed, or begin_*_attempt, still closes one', () => {
    expect(count(verify, "status: 'failed', failure_code: closed.failureCode,")).toBe(1);
  });
});

describe('duplicates: detected on both flows, and never taken for an attempt', () => {
  const verify = stripComments(readFileSync(new URL('./moyasarVerify.ts', import.meta.url), 'utf8'));
  const paid = block(
    section(
      verify,
      'export async function validateAndConfirmMoyasarPayment(',
      'export async function verifyMoyasarAttempt(',
    ),
    "if (outcome === 'paid' && allMatch) {",
  );

  it('session flow: stamp, finalize, then read back THIS payment before reporting paid', () => {
    const steps = [
      'const stamp = await stampPaymentRef(admin, attempt.id, paymentId);',
      "if (stamp.kind === 'other') {",
      "admin.rpc('finalize_checkout_session'",
      ".eq('provider', 'moyasar').eq('provider_ref', paymentId).maybeSingle();",
      'if (!isGenuineConfirmation(mine, orderId)) {',
      "return { outcome: 'paid', paid: true, orderId };",
    ].map((step) => paid.indexOf(step));
    for (const at of steps) expect(at).toBeGreaterThan(-1);
    expect([...steps].sort((a, b) => a - b)).toEqual(steps);
  });

  it('order flow: an order paid by another payment is refused before the stamp and the confirm', () => {
    const order = paid.slice(paid.indexOf('} else {'));
    // Updated deliberately (2026-11-12, second round): an attempt already
    // carrying this payment id is itself the record ('stamped').
    const check = order.indexOf(
      "String(attempt.provider_ref ?? '') === paymentId ? 'stamped' : 'insert', attempt.order_id,",
    );
    expect(check).toBeGreaterThan(-1);
    expect(check).toBeLessThan(order.indexOf('await stampPaymentRef(admin, attempt.id, paymentId)'));
    expect(check).toBeLessThan(order.indexOf("admin.rpc('confirm_order_payment'"));
  });

  it('order flow: the lock-path refusal from confirm_order_payment is a duplicate, checked before any other error', () => {
    const order = paid.slice(paid.indexOf('} else {'));
    const confirm = order.indexOf("admin.rpc('confirm_order_payment'");
    const lock = order.indexOf('if (isOrderAlreadyPaidByAnother(error)) {');
    const generic = order.indexOf('if (error) {', confirm);
    expect(lock).toBeGreaterThan(confirm);
    expect(lock).toBeLessThan(generic);
    expect(order.slice(lock, generic)).toContain("return await duplicate('stamped', attempt.order_id);");
  });

  it('confirm_order_payment raises the one message the caller matches, after the early return', async () => {
    const { ORDER_ALREADY_PAID_BY_ANOTHER } = await import('./moyasar.ts');
    const sql = readFileSync(
      new URL('../../migrations/20261003120000_moyasar_only_payments.sql', import.meta.url),
      'utf8',
    );
    const body = sql.slice(sql.indexOf('create or replace function public.confirm_order_payment('));
    const early = body.indexOf("and provider_ref = p_provider_ref and status = 'paid'");
    const refusal = body.indexOf(
      `if v_order.payment_status = 'paid' then\n    raise exception '${ORDER_ALREADY_PAID_BY_ANOTHER}'\n      using errcode = 'P0001'`,
    );
    expect(early).toBeGreaterThan(-1);
    expect(refusal).toBeGreaterThan(early);
    expect(refusal).toBeLessThan(body.indexOf('if p_amount is distinct from v_order.total then'));
  });

  it('records a duplicate as failed, never as paid', () => {
    const rec = section(
      verify,
      'async function recordDuplicatePayment(',
      'export async function validateAndConfirmMoyasarPayment(',
    );
    expect(rec).toContain("status: 'failed',");
    expect(rec).toContain('failure_code: DUPLICATE_PAYMENT,');
    expect(rec).not.toContain("status: 'paid'");
    expect(rec).toContain("return { outcome: 'failed', paid: false, reason: DUPLICATE_PAYMENT,");
  });

  it('every lookup of "the newest attempt" skips a recorded duplicate', () => {
    // Three: the newest attempt, the older invoices asked before a terminal
    // answer, and the open attempts a changed-cart abandon judges.
    expect(count(code('payment-verify'), '.or(NOT_A_DUPLICATE_FILTER)')).toBe(3);
    expect(code('payment-verify')).toContain('latestMoyasarAttempt(admin, ');
    expect(count(code('payment-test-config'), '.or(NOT_A_DUPLICATE_FILTER)')).toBe(1);
    expect(code('payment-webhook')).toContain(
      ".eq('provider', 'moyasar').eq('provider_ref', paymentId).or(NOT_A_DUPLICATE_FILTER).maybeSingle();",
    );
  });

  it('payment-verify answers the session or order itself for a duplicate, never failed', () => {
    const src = code('payment-verify');
    // Three: the order flow, the session's newest attempt, its older invoices.
    expect(count(src, 'if (result.reason === DUPLICATE_PAYMENT) {')).toBe(3);
  });

  it('the webhook asks Moyasar to retry an outcome it could not establish', () => {
    expect(fnBody(code('payment-webhook'), 'async function handleMoyasarWebhook(')).toContain(
      "if (isRetryableConfirmReason(result.reason)) {",
    );
  });
});

describe('payment-verify decides a dead session before it needs a key', () => {
  const src = code('payment-verify');
  const session = fnBody(src, 'async function sessionVerifyAnswer(');

  it('reads the session expiry and the attempt before the payment configuration', () => {
    expect(session).toContain(".select('id, status, order_id, expires_at')");
    const attempt = session.indexOf("await latestMoyasarAttempt(admin, 'checkout_session_id', sessionId);");
    const verdict = session.indexOf('const verdict = decideSessionVerify({');
    const config = session.indexOf("await getProviderConfig(admin, 'payment');");
    expect(attempt).toBeGreaterThan(-1);
    expect(verdict).toBeGreaterThan(attempt);
    expect(config).toBeGreaterThan(session.indexOf("if (verdict.kind === 'terminal') {"));
  });

  it('a failed read is pending, and nothing here writes the session', () => {
    expect(session).toContain("if (!latest.ok) return { body: { status: 'pending' } };");
    expect(src).not.toMatch(/from\('checkout_sessions'\)[^;]*\.update\(/);
  });
});

describe('the app drops a saved session only when nothing can be paid on it', () => {
  const screen = readFileSync(
    new URL('../../../apps/mobile/src/features/checkout/CheckoutScreen.tsx', import.meta.url),
    'utf8',
  );
  const refused = block(
    screen,
    "if (init.status === 'disabled' || (!init.checkoutUrl && !init.needsVerify)) {",
  );

  it('clears at once for a total under the minimum, and says what to change', () => {
    const below = block(refused, 'if (refusalDropsSession(init)) {');
    expect(below).toContain('await pending.clear();');
    expect(below).toContain("setError(t('payBelowMinimum'));");
  });

  it('otherwise asks payment-verify instead of clearing blindly', () => {
    const rest = refused.slice(
      refused.indexOf("setPayFlow({ state: 'error', sessionId, message: t('payUnavailable'), reason: 'unavailable' });"),
    );
    expect(rest).toContain('void settleRefusedSession();');
    expect(rest).not.toContain('clearPendingSession');
    expect(block(screen, 'const settleRefusedSession = async () => {')).toContain('recoverPendingSession({');
  });
});

// 2026-11-18: a customer who changed their cart after a refused card payment
// was shown the old checkout's amount. payment-verify's 'abandon' action drops
// such a checkout, and only when nobody has started paying it.
describe("payment-verify 'abandon': drop a replaced checkout only when nothing can be paid on it", () => {
  const src = code('payment-verify');
  const handler = fnBody(src, 'Deno.serve(');
  const abandon = fnBody(src, 'async function abandonSession(');

  it('is reached only by an explicit action, before the plain session verify', () => {
    const gate = handler.indexOf("if (sessionId && body.action === 'abandon') return await abandonSession(");
    expect(gate).toBeGreaterThan(-1);
    expect(handler.indexOf('if (sessionId) return await verifySession(')).toBeGreaterThan(gate);
  });

  it('starts from the ordinary verify answer and goes on only while it is pending', () => {
    const first = abandon.indexOf('const first = await sessionVerifyAnswer(supaUser, admin, sessionId);');
    expect(first).toBeGreaterThan(-1);
    expect(abandon.indexOf("if (first.body.status !== 'pending') return json(first.body, 200);")).toBeGreaterThan(first);
  });

  it('refuses while an invoice is being created, unreadable, or has a payment under way', () => {
    for (const reason of ['attempts_unreadable', 'invoice_being_created', 'no_config', 'no_key',
      'invoice_unreadable', 'payment_in_progress', 'cancel_not_confirmed']) {
      expect(abandon).toContain(`return keep('${reason}');`);
    }
    expect(abandon).toContain("return json({ status: 'pending' }, 200);");
    expect(abandon).toContain("if (verdict === 'in_progress') return keep('payment_in_progress');");
  });

  it('judges EVERY invoice before cancelling any, and closes an attempt only after its cancel is confirmed', () => {
    const judgeLoop = abandon.indexOf('for (const rec of open) {');
    const cancelLoop = abandon.indexOf('for (const { rec, key } of toCancel) {');
    expect(judgeLoop).toBeGreaterThan(-1);
    expect(cancelLoop).toBeGreaterThan(judgeLoop);
    const cancel = abandon.slice(cancelLoop);
    const confirmed = cancel.indexOf("if (!res.ok || !invoiceCancelConfirmed(res.body)) return keep('cancel_not_confirmed');");
    expect(confirmed).toBeGreaterThan(-1);
    expect(cancel.indexOf("status: 'failed', failure_code: 'invoice_canceled'")).toBeGreaterThan(confirmed);
  });

  it('answers with the ordinary verify again, and never writes the session row', () => {
    expect(abandon).toContain('const after = await sessionVerifyAnswer(supaUser, admin, sessionId);');
    expect(src).not.toMatch(/from\('checkout_sessions'\)[^;]*\.update\(/);
  });
});

describe('the app asks to abandon only a checkout begun for a DIFFERENT cart', () => {
  const screen = readFileSync(
    new URL('../../../apps/mobile/src/features/checkout/CheckoutScreen.tsx', import.meta.url),
    'utf8',
  );
  const api = readFileSync(new URL('../../../apps/mobile/src/services/api.ts', import.meta.url), 'utf8');

  it('sends the abandon action to payment-verify', () => {
    expect(api).toContain("invokePaymentFn<PaymentVerifyResult>('payment-verify', { checkoutSessionId, action: 'abandon' })");
  });

  it('passes the current cart on entry and before every order, and not after a refusal', () => {
    expect(count(screen, 'currentCartKey: cart.idempotencyKey,')).toBe(2);
    expect(count(screen, 'abandon: (id) => payments.abandonSession(id),')).toBe(2);
    expect(block(screen, 'const settleRefusedSession = async () => {')).not.toContain('abandon');
  });

  it('records the cart key only when a checkout is begun, so a resume keeps its own', () => {
    // Since F-X02-001 the card checkout key is recorded alongside the cart key.
    expect(screen).toContain('await runOnlinePayment(session.id, cart.idempotencyKey, checkoutKey);');
    expect(screen).toContain('await pending.save(sessionId, Date.now(), cartKey, checkoutKey, cartPrint);');
    expect(count(screen, 'runOnlinePayment(session.id')).toBe(1);
    // Audit item 4 (F-DELTA-08-001): the screen-entry resume reopens a saved
    // checkout only when its total is the one on screen. It used to call
    // runOnlinePayment unconditionally, and this test pinned that line.
    expect(screen).not.toContain("else if (rec.kind === 'resume') { void runOnlinePayment(rec.sessionId); }");
    expect(screen).toContain(
      'if (sessionTotalMatchesShown(resumedTotal, shownTotalRef.current)) void runOnlinePayment(rec.sessionId);',
    );
  });
});
