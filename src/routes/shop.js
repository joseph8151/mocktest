import { Hono } from 'hono';
import { uid, now } from '../lib/util.js';
import { requireUser, loadUser, accountGate } from '../lib/auth.js';
import { rateLimited, tooMany, audit, maskEmail } from '../lib/security.js';
import { kcpEnabled, kcpCanApprove, kcpConfig, kcpRegister, kcpFields, kcpMobileAction, kcpApprove, kcpCancel, kcpOrderId, KCP_METHODS } from '../lib/kcp.js';
import {
  fulfillOrder, stripeCreateCheckout, stripeVerify, stripeRetrieveSession,
  portoneVerifyAndFulfill, portoneGetPayment, portoneVerifyWebhook, recheckOrder, failOrder,
} from '../lib/payments.js';
import { bankAccount, cleanDepositor, BANK_DAYS } from '../lib/bank.js';
import { sendMail, mailBankOrder } from '../lib/email.js';
import { operatorAlert, maskTail } from '../lib/notify.js';
import { manualSettings } from '../lib/sections.js';

import { EXAMS, bankOf } from '../lib/exam.js';
const app = new Hono();

// Per-isolate caches for values that change rarely (saves a D1 round trip on every page load).
let readyCache = { at: 0, v: null }, noticeCache = { at: 0, v: undefined };
export async function readyExams(env) {
  if (readyCache.v && Date.now() - readyCache.at < 60000) return readyCache.v;
  // sellable only when every scored section can fill at least one full test (a new exam whose bank is half-reviewed stays hidden)
  // …and every level's own difficulty band can (so 한국사 심화 never opens on 기본 questions alone)
  const rows = (await env.DB.prepare(`SELECT exam_type, section, difficulty d, COUNT(*) n FROM questions WHERE active=1 AND substr(id,-1) NOT IN ('0','8') GROUP BY exam_type, section, difficulty`).all()).results;
  const have = new Map(rows.map((r) => [`${r.exam_type}|${r.section}|${r.d}`, r.n]));
  const inBand = (t, sec, lo, hi) => { let n = 0; for (let d = lo; d <= hi; d++) n += have.get(`${t}|${sec}|${d}`) || 0; return n; };
  const v = new Set(Object.entries(EXAMS).filter(([t, ex]) => (ex.levels?.length ? ex.levels : [{ dmin: 1, dmax: 6 }]).every((lv) => ex.sections.filter((x) => !x.manual).every((x) => inBand(bankOf(t), x.key, lv.dmin, lv.dmax) >= (lv.n?.[x.key] ?? x.n)))).map(([t]) => t));
  readyCache = { at: Date.now(), v }; return v;
}
async function siteNotice(env) {
  if (noticeCache.v !== undefined && Date.now() - noticeCache.at < 30000) return noticeCache.v;
  const v = (await env.DB.prepare(`SELECT value FROM settings WHERE key='notice'`).first())?.value || null;
  noticeCache = { at: Date.now(), v }; return v;
}
export const clearNoticeCache = () => { noticeCache = { at: 0, v: undefined }; popupCache = { at: 0, v: undefined }; };
// Promo popup (관리자 → 대시보드). Until the admin saves one, a default "무통장입금만 가능" popup shows once a bank account is set and KCP is not set up.
export const DEFAULT_POPUP = { on: true, title: '지금은 무통장입금으로 결제해요', body: '카드 결제는 준비 중이며, 현재는 무통장입금으로만 결제할 수 있습니다.\n입금하시면 30분~1시간 안에 확인하고 이용권을 바로 지급해 드립니다.\n주문하면 입금 계좌와 금액을 화면과 이메일로 안내해 드려요.' };
let popupCache = { at: 0, v: undefined };
async function sitePopup(env) {
  if (popupCache.v !== undefined && Date.now() - popupCache.at < 30000) return popupCache.v;
  let v = null;
  const row = await env.DB.prepare(`SELECT value FROM settings WHERE key='popup'`).first();
  if (row?.value) { try { const p = JSON.parse(row.value); v = p.on && (p.title || p.body) ? p : null; } catch {} }
  else if (!kcpEnabled(env) && (await bankAccount(env))) v = DEFAULT_POPUP; // card payment is live: no "무통장입금만" notice
  popupCache = { at: Date.now(), v }; return v;
}
app.get('/config', async (c) => c.json({
  site: c.env.SITE_NAME,
  turnstile: c.env.TURNSTILE_SITE_KEY && c.env.TURNSTILE_SECRET ? c.env.TURNSTILE_SITE_KEY : null,
  kakao: !!c.env.KAKAO_REST_KEY,
  notice: await siteNotice(c.env),
  popup: await sitePopup(c.env),
  manual: await manualSettings(c.env), // which teacher-graded sections are offered (speaking / essay)
  biz: Object.fromEntries(Object.entries({ name: c.env.BIZ_NAME, owner: c.env.BIZ_OWNER, regNo: c.env.BIZ_REG_NO, salesNo: c.env.BIZ_SALES_NO, address: c.env.BIZ_ADDRESS, contact: c.env.BIZ_CONTACT })
    .map(([k, v]) => [k, /^\s*\(.*\)\s*$/.test(v || '') ? '' : String(v || '').trim()])), // unset or placeholder "(…)" values are left out of the footer
}));

app.get('/products', async (c) => {
  const admin = (await loadUser(c))?.role === 'admin'; // the 1,000-won payment test product is only visible to admins
  const { results } = await c.env.DB.prepare(`SELECT * FROM products WHERE active=1 OR (?1 AND id='p-test') ORDER BY sort,price_krw`).bind(admin ? 1 : 0).all();
  // never sell an exam that has no questions yet (e.g. a new category whose bank is still being reviewed)
  const [ready, bank] = await Promise.all([readyExams(c.env), bankAccount(c.env)]);
  return c.json({
    products: results.filter((p) => p.id === 'p-test' || ready.has(p.exam_type)),
    payment: { kcp: kcpEnabled(c.env), stripe: !!c.env.STRIPE_SECRET_KEY, portone: !!(c.env.PORTONE_STORE_ID && c.env.PORTONE_CHANNEL_KEY),
      portoneStoreId: c.env.PORTONE_STORE_ID || null, portoneChannelKey: c.env.PORTONE_CHANNEL_KEY || null, bank: !!bank && bankOpen(c.env) },
  });
});

/** Look up a coupon and work out the discounted prices for one product. Returns { error } or { coupon, krw, usd }. */
export async function applyCoupon(env, code, product) {
  code = String(code || '').trim().toUpperCase();
  if (!code) return { krw: product.price_krw, usd: product.price_usd_cents, coupon: null };
  const cp = await env.DB.prepare('SELECT * FROM coupons WHERE code=? AND active=1').bind(code).first();
  if (!cp || (cp.expires_at && cp.expires_at < now()) || (cp.max_uses != null && cp.used >= cp.max_uses)) return { error: '사용할 수 없는 쿠폰입니다.' };
  if (cp.exam_type && cp.exam_type !== product.exam_type) return { error: `이 쿠폰은 ${cp.exam_type} 상품에만 쓸 수 있습니다.` };
  if (product.id === 'p-test') return { error: '테스트 상품에는 쿠폰을 쓸 수 없습니다.' };
  const ratio = cp.kind === 'percent' ? Math.min(90, Math.max(1, cp.value)) / 100 : Math.min(0.9, cp.value / product.price_krw);
  // Never below the PG minimums (KRW 1,000 / USD 1.00).
  const krw = Math.max(1000, Math.round((product.price_krw * (1 - ratio)) / 100) * 100);
  const usd = Math.max(100, Math.round(product.price_usd_cents * (1 - ratio)));
  return { coupon: cp.code, krw, usd, label: cp.kind === 'percent' ? `${cp.value}% 할인` : `${cp.value.toLocaleString()}원 할인` };
}

async function newOrder(c, productId, provider, couponCode, gift = false) {
  const user = c.get('user');
  if (await rateLimited(c.env, `checkout|${user.id}`, 30, 600000)) return { limited: true };
  const gate = accountGate(c.env, user); if (gate) return { gate };
  const product = await c.env.DB.prepare(`SELECT * FROM products WHERE id=?1 AND (active=1 OR (?2 AND id='p-test'))`).bind(productId, user.role === 'admin' ? 1 : 0).first();
  if (!product || (product.id !== 'p-test' && !(await readyExams(c.env)).has(product.exam_type))) return {};
  const price = await applyCoupon(c.env, couponCode, product);
  if (price.error) return { couponError: price.error };
  if (provider === 'bank' && product.id === 'p-test') return { couponError: '테스트 상품은 무통장입금을 쓸 수 없습니다.' };
  const currency = provider === 'stripe' ? 'USD' : 'KRW';
  const amount = provider === 'stripe' ? price.usd : price.krw;
  const list = provider === 'stripe' ? product.price_usd_cents : product.price_krw;
  const order = { id: uid(), user_id: user.id, product_id: product.id, provider, amount, currency, created_at: now(), coupon: price.coupon, list_amount: list, gift: gift && product.id !== 'p-test' ? 1 : 0 };
  return { user, product, order };
}
const orderProblem = (c, r) => r.limited ? tooMany(c) : r.gate ? c.json(r.gate, 403) : r.couponError ? c.json({ error: r.couponError }, 400) : !r.product ? c.json({ error: '상품을 찾을 수 없습니다.' }, 404) : null;
const insertOrder = (c, order, providerRef) => ({
  run: async () => {
    await c.env.DB.prepare(
      `INSERT INTO orders (id,user_id,product_id,provider,provider_ref,amount,currency,status,created_at,coupon,list_amount,gift) VALUES (?,?,?,?,?,?,?,'pending',?,?,?,?)`
    ).bind(order.id, order.user_id, order.product_id, order.provider, providerRef, order.amount, order.currency, order.created_at, order.coupon || null, order.list_amount, order.gift).run();
    await audit(c, 'order.create', order.id, { provider: order.provider, product: order.product_id, amount: order.amount, currency: order.currency, list: order.list_amount, coupon: order.coupon || null, gift: !!order.gift });
  },
});

app.post('/coupons/check', requireUser, async (c) => {
  if (await rateLimited(c.env, `coupon|${c.get('user').id}`, 20, 600000)) return tooMany(c);
  const { code, productId } = await c.req.json().catch(() => ({}));
  const product = await c.env.DB.prepare('SELECT * FROM products WHERE id=? AND active=1').bind(productId).first();
  if (!product) return c.json({ error: '상품을 찾을 수 없습니다.' }, 404);
  const r = await applyCoupon(c.env, code, product);
  return r.error ? c.json(r, 400) : c.json(r);
});

/* ---- Stripe ---- */
app.post('/pay/stripe/checkout', requireUser, async (c) => {
  if (!c.env.STRIPE_SECRET_KEY) return c.json({ error: 'Stripe가 설정되지 않았습니다.' }, 503);
  const { productId, coupon, gift } = await c.req.json().catch(() => ({}));
  const r = await newOrder(c, productId, 'stripe', coupon, !!gift); const bad = orderProblem(c, r); if (bad) return bad;
  const { user, product, order } = r;
  const session = await stripeCreateCheckout(c.env, { order, product, user });
  await insertOrder(c, order, session.id).run();
  return c.json({ url: session.url });
});

// Fallback in case the webhook is delayed: success page asks us to confirm.
app.post('/pay/stripe/confirm', requireUser, async (c) => {
  const { orderId } = await c.req.json().catch(() => ({}));
  const o = await c.env.DB.prepare('SELECT * FROM orders WHERE id=? AND user_id=? AND provider=?').bind(orderId, c.get('user').id, 'stripe').first();
  if (!o) return c.json({ error: 'not found' }, 404);
  if (o.status !== 'paid') {
    const s = await stripeRetrieveSession(c.env, o.provider_ref);
    if (s.payment_status === 'paid' && s.amount_total === o.amount) await fulfillOrder(c.env, o.id, o.provider_ref);
  }
  const fresh = await c.env.DB.prepare('SELECT status FROM orders WHERE id=?').bind(o.id).first();
  return c.json({ status: fresh.status });
});

app.post('/webhooks/stripe', async (c) => {
  const raw = await c.req.text();
  if (!c.env.STRIPE_WEBHOOK_SECRET || !(await stripeVerify(c.env.STRIPE_WEBHOOK_SECRET, raw, c.req.header('stripe-signature'))))
    return c.json({ error: 'bad signature' }, 400);
  const ev = JSON.parse(raw);
  if (await c.env.DB.prepare('SELECT 1 FROM webhook_events WHERE id=?').bind(ev.id).first()) return c.json({ ok: true, duplicate: true });
  const obj = ev.data?.object || {};
  const orderId = obj.metadata?.order_id || obj.client_reference_id;
  const o = orderId && (await c.env.DB.prepare('SELECT * FROM orders WHERE id=?').bind(orderId).first());
  if (o && (ev.type === 'checkout.session.completed' || ev.type === 'checkout.session.async_payment_succeeded')) {
    if (obj.payment_status === 'paid' && obj.amount_total === o.amount) await fulfillOrder(c.env, o.id, obj.id);
  } else if (o && (ev.type === 'checkout.session.expired' || ev.type === 'checkout.session.async_payment_failed')) {
    await failOrder(c.env, `o.id=? AND o.status='pending'`, [o.id], ev.type);
  }
  // Record the event only after it was handled: if handling threw, Stripe's retry must not be treated as a duplicate.
  await c.env.DB.prepare('INSERT OR IGNORE INTO webhook_events (id,created_at) VALUES (?,?)').bind(ev.id, now()).run();
  return c.json({ ok: true });
});

/* ---- PortOne V2 ---- */
app.post('/pay/portone/prepare', requireUser, async (c) => {
  if (!c.env.PORTONE_API_SECRET || !c.env.PORTONE_STORE_ID) return c.json({ error: '포트원이 설정되지 않았습니다.' }, 503);
  const { productId, coupon, gift } = await c.req.json().catch(() => ({}));
  const r = await newOrder(c, productId, 'portone', coupon, !!gift); const bad = orderProblem(c, r); if (bad) return bad;
  const { user, product, order } = r;
  const paymentId = `pay-${order.id}`;
  await insertOrder(c, order, paymentId).run();
  return c.json({
    orderId: order.id, paymentId, orderName: product.title, totalAmount: order.amount, currency: 'KRW',
    storeId: c.env.PORTONE_STORE_ID, channelKey: c.env.PORTONE_CHANNEL_KEY,
    customer: { fullName: user.name, email: user.email },
  });
});

app.post('/pay/portone/complete', requireUser, async (c) => {
  const { orderId } = await c.req.json().catch(() => ({}));
  const o = await c.env.DB.prepare('SELECT id FROM orders WHERE id=? AND user_id=? AND provider=?').bind(orderId, c.get('user').id, 'portone').first();
  if (!o) return c.json({ error: 'not found' }, 404);
  const r = await portoneVerifyAndFulfill(c.env, o.id);
  return c.json(r, r.ok || r.pending ? 200 : 400);
});

app.post('/webhooks/portone', async (c) => {
  const raw = await c.req.text();
  if (!c.env.PORTONE_WEBHOOK_SECRET || !(await portoneVerifyWebhook(c.env.PORTONE_WEBHOOK_SECRET, raw, c.req.raw.headers)))
    return c.json({ error: 'bad signature' }, 400);
  const ev = JSON.parse(raw);
  const paymentId = ev.data?.paymentId;
  if (paymentId && /Transaction\.(Paid|Ready|VirtualAccountIssued)/.test(ev.type || '')) {
    const o = await c.env.DB.prepare('SELECT id FROM orders WHERE provider=? AND provider_ref=?').bind('portone', paymentId).first();
    if (o) { const r = await portoneVerifyAndFulfill(c.env, o.id); if (r.error === '결제 조회 실패') return c.json({ error: 'lookup failed, retry' }, 503); }
  }
  if (paymentId && /Transaction\.(Failed|Cancelled)/.test(ev.type || '')) {
    await failOrder(c.env, `o.provider='portone' AND o.provider_ref=? AND o.status IN ('pending','awaiting_deposit')`, [paymentId], ev.type);
  }
  return c.json({ ok: true });
});

/* ---- KCP direct ("표준웹") ---- */
app.post('/pay/kcp/register', requireUser, async (c) => {
  if (!kcpEnabled(c.env)) return c.json({ error: 'KCP가 설정되지 않았습니다.' }, 503);
  const { productId, payMethod = 'CARD', coupon, gift, mobile } = await c.req.json().catch(() => ({}));
  if (!KCP_METHODS[payMethod]) return c.json({ error: '카드·계좌이체·휴대폰 결제 중에서 선택해 주세요.' }, 400); // 가상계좌 would need KCP's deposit notification
  const r = await newOrder(c, productId, 'kcp', coupon, !!gift); const bad = orderProblem(c, r); if (bad) return bad;
  const { product, order } = r, user = c.get('user');
  const ordr = kcpOrderId(order.id), retUrl = `${c.env.SITE_URL}/api/pay/kcp/return`;
  await insertOrder(c, order, ordr).run();
  await c.env.DB.prepare('UPDATE orders SET meta=? WHERE id=?').bind(JSON.stringify({ kcpMethod: payMethod }), order.id).run();
  const args = { orderId: ordr, amount: order.amount, goodName: product.title, payMethod, retUrl, buyer: { name: user.name, email: user.email, id: user.id.slice(0, 20) }, mobile: !!mobile, siteName: c.env.SITE_NAME || 'MockTest Lab' };
  const fields = kcpFields(c.env, args);
  if (!mobile) return c.json({ orderId: order.id, mode: 'pc', script: kcpConfig(c.env).script, form: { method: 'POST', action: retUrl, fields } });
  let reg;
  try { reg = await kcpRegister(c.env, { ...args, userAgent: c.req.header('user-agent') }); }
  catch (e) { console.error('kcp register', e); await failOrder(c.env, `o.id=? AND o.status='pending'`, [order.id], 'kcp register failed'); return c.json({ error: 'KCP 결제창을 준비하지 못했습니다. 잠시 후 다시 시도해 주세요.' }, 502); }
  return c.json({ orderId: order.id, mode: 'mobile', form: { method: 'POST', action: kcpMobileAction(reg.payUrl), fields: { ...fields, approval_key: reg.approvalKey, PayUrl: reg.payUrl } } });
});

// KCP posts the buyer back here (cross-site form POST, no cookie needed): approve server-side, verify the amount, then grant.
app.post('/pay/kcp/return', async (c) => {
  const b = await c.req.parseBody();
  const o = await c.env.DB.prepare(`SELECT * FROM orders WHERE provider='kcp' AND provider_ref=?`).bind(String(b.ordr_idxx || '')).first();
  const home = c.env.SITE_URL;
  if (!o) return c.redirect(`${home}/#/pay/cancel`, 303);
  if (o.status === 'paid') return c.redirect(`${home}/#/pay/success?order=${o.id}&provider=kcp`, 303);
  if (b.res_cd !== '0000') {
    await failOrder(c.env, `o.id=? AND o.status='pending'`, [o.id], `kcp ${String(b.res_cd || '').slice(0, 10)}`);
    return c.redirect(`${home}/#/pay/cancel`, 303);
  }
  if (!kcpCanApprove(c.env)) { // window works but the PG-API certificate is not installed yet: nothing was charged
    await failOrder(c.env, `o.id=? AND o.status='pending'`, [o.id], 'kcp approval not configured');
    return c.redirect(`${home}/#/pay/cancel?msg=${encodeURIComponent('카드 결제 승인 준비 중입니다. 결제는 진행되지 않았습니다. 무통장입금을 이용해 주세요.')}`, 303);
  }
  try {
    const a = await kcpApprove(c.env, b, { amount: o.amount, payMethod: JSON.parse(o.meta || '{}').kcpMethod });
    if (!a.ok) throw new Error('approval refused');
    if (a.amount !== o.amount) { // never grant on a mismatching amount; try to void what KCP just approved
      await failOrder(c.env, 'o.id=?', [o.id], `amount mismatch ${a.amount}≠${o.amount}`);
      if (a.tno) await kcpCancel(c.env, { tno: a.tno, reason: '금액 불일치 자동취소' }).catch(() => {});
      return c.redirect(`${home}/#/pay/cancel`, 303);
    }
    await c.env.DB.prepare('UPDATE orders SET meta=? WHERE id=?').bind(JSON.stringify({ ...JSON.parse(o.meta || '{}'), tno: a.tno }), o.id).run();
    await fulfillOrder(c.env, o.id, o.provider_ref);
    return c.redirect(`${home}/#/pay/success?order=${o.id}&provider=kcp`, 303);
  } catch (e) {
    console.error('kcp approve', e); // e.g. timeout after KCP approved: flag for an admin to verify in the KCP console and confirm manually
    await c.env.DB.prepare(`UPDATE orders SET meta=? WHERE id=?`).bind(JSON.stringify({ ...JSON.parse(o.meta || '{}'), error: 'approve-failed', at: Date.now() }), o.id).run();
    return c.redirect(`${home}/#/pay/cancel?msg=${encodeURIComponent('결제 승인 확인이 지연되고 있습니다. 결제가 완료됐다면 고객센터로 알려 주세요.')}`, 303);
  }
});

/* ---- 무통장입금 ---- */
// Once KCP card approval works (PG-API certificate installed), 무통장입금 is no longer offered; BANK_WITH_CARD=1 keeps both.
const bankOpen = (env) => !kcpCanApprove(env) || env.BANK_WITH_CARD === '1';
const expireBank = (env) => failOrder(env, `o.provider='bank' AND o.status='awaiting_deposit' AND o.created_at<?`, [now() - BANK_DAYS * 86400000], `no deposit within ${BANK_DAYS} days`);
const bankView = (o, acct) => { const m = JSON.parse(o.meta || '{}'); return { orderId: o.id, status: o.status, amount: o.amount, title: o.title, depositor: m.depositor, cashReceipt: m.cashReceipt || null, expiresAt: o.created_at + BANK_DAYS * 86400000, account: acct }; };
app.post('/pay/bank/order', requireUser, async (c) => {
  const acct = await bankAccount(c.env);
  if (!acct || !bankOpen(c.env)) return c.json({ error: acct ? '무통장입금은 더 이상 받지 않습니다. 카드 결제를 이용해 주세요.' : '무통장입금을 받을 계좌가 설정되지 않았습니다.' }, 503);
  const b = await c.req.json().catch(() => ({}));
  const depositor = cleanDepositor(b.depositor);
  if (depositor.length < 2) return c.json({ error: '입금자명을 입력해 주세요.' }, 400);
  let cashReceipt = null;
  if (b.cashReceipt && b.cashReceipt.type !== 'none') {
    const type = b.cashReceipt.type === 'business' ? 'business' : 'personal', num = String(b.cashReceipt.number || '').replace(/\D/g, '');
    if (type === 'personal' ? !/^01\d{8,9}$/.test(num) : !/^\d{10}$/.test(num)) return c.json({ error: type === 'personal' ? '현금영수증용 휴대폰 번호를 확인해 주세요.' : '사업자등록번호 10자리를 확인해 주세요.' }, 400);
    cashReceipt = { type, number: num };
  }
  await expireBank(c.env);
  const open = await c.env.DB.prepare(`SELECT COUNT(*) n FROM orders WHERE user_id=? AND provider='bank' AND status='awaiting_deposit'`).bind(c.get('user').id).first();
  if (open.n >= 3) return c.json({ error: '입금 대기 중인 주문이 3건 있습니다. 입금하거나 취소한 뒤 다시 주문해 주세요.' }, 409);
  const r = await newOrder(c, b.productId, 'bank', b.coupon, !!b.gift); const bad = orderProblem(c, r); if (bad) return bad;
  const { user, product, order } = r;
  await insertOrder(c, order, null).run();
  await c.env.DB.prepare(`UPDATE orders SET status='awaiting_deposit', meta=? WHERE id=?`).bind(JSON.stringify({ depositor, cashReceipt, account: acct }), order.id).run();
  const view = bankView({ ...order, status: 'awaiting_deposit', title: product.title, meta: JSON.stringify({ depositor, cashReceipt }) }, acct);
  await sendMail(c.env, user.email, `[${c.env.SITE_NAME}] 입금 안내`, mailBankOrder(c.env, user.name, view));
  c.executionCtx.waitUntil(operatorAlert(c.env, `무통장입금 주문 · ${depositor} · ${order.amount.toLocaleString()}원`, {
    상품: product.title, 입금자명: depositor, 금액: `${order.amount.toLocaleString()}원`, 회원: `${user.name} (${maskEmail(user.email)})`, 주문번호: order.id.slice(0, 8),
    현금영수증: cashReceipt ? `${cashReceipt.type === 'business' ? '지출증빙' : '소득공제'} 신청 (번호 ${maskTail(cashReceipt.number)} · 전체는 관리자 → 주문)` : '신청 안 함', 선물: order.gift ? '예' : '아니오',
    할일: '통장에서 입금 확인 후 관리자 → 주문 → "입금 확인" (확인 후 30분~1시간 안에 처리)', 관리자화면: `${c.env.SITE_URL}/#/admin/orders?f=bank`,
  }));
  return c.json(view);
});
app.get('/pay/bank/:id', requireUser, async (c) => {
  const o = await c.env.DB.prepare(`SELECT o.*, p.title FROM orders o JOIN products p ON p.id=o.product_id WHERE o.id=? AND o.user_id=? AND o.provider='bank'`).bind(c.req.param('id'), c.get('user').id).first();
  if (!o) return c.json({ error: 'not found' }, 404);
  return c.json(bankView(o, JSON.parse(o.meta || '{}').account || (await bankAccount(c.env))));
});
app.post('/pay/bank/:id/cancel', requireUser, async (c) => {
  const o = await c.env.DB.prepare(`SELECT id FROM orders WHERE id=? AND user_id=? AND provider='bank' AND status='awaiting_deposit'`).bind(c.req.param('id'), c.get('user').id).first();
  if (!o) return c.json({ error: '취소할 수 없는 주문입니다.' }, 400);
  await failOrder(c.env, `o.id=? AND o.status='awaiting_deposit'`, [o.id], 'cancelled by customer');
  return c.json({ ok: true });
});

app.get('/orders/:id/status', requireUser, async (c) => {
  const o = await c.env.DB.prepare('SELECT status FROM orders WHERE id=? AND user_id=?').bind(c.req.param('id'), c.get('user').id).first();
  return o ? c.json({ status: o.status }) : c.json({ error: 'not found' }, 404);
});

app.get('/orders', requireUser, async (c) => {
  await failOrder(c.env, `o.status='pending' AND o.created_at<?`, [now() - 3 * 86400000], 'abandoned (3 days)'); // abandoned checkouts
  await expireBank(c.env);
  const { results } = await c.env.DB.prepare(
    `SELECT o.id,o.provider,o.amount,o.currency,o.status,o.created_at,o.paid_at,p.title,
            (SELECT status FROM refund_requests r WHERE r.order_id=o.id) AS refund_status
     FROM orders o JOIN products p ON p.id=o.product_id
     WHERE o.user_id=? AND (o.status!='pending' OR o.created_at>?) AND NOT (o.status='failed' AND o.created_at<?) ORDER BY o.created_at DESC`
  ).bind(c.get('user').id, now() - 3 * 86400000, now() - 7 * 86400000).all();
  return c.json({ orders: results });
});

app.post('/orders/:id/recheck', requireUser, async (c) => {
  const o = await c.env.DB.prepare('SELECT * FROM orders WHERE id=? AND user_id=?').bind(c.req.param('id'), c.get('user').id).first();
  return o ? c.json(await recheckOrder(c.env, o)) : c.json({ error: 'not found' }, 404);
});

app.post('/orders/:id/request-refund', requireUser, async (c) => {
  if (await rateLimited(c.env, `refundreq|${c.get('user').id}`, 10, 3600000)) return tooMany(c);
  const { reason } = await c.req.json().catch(() => ({}));
  const o = await c.env.DB.prepare(`SELECT id FROM orders WHERE id=? AND user_id=? AND status='paid' AND provider!='admin'`).bind(c.req.param('id'), c.get('user').id).first();
  if (!o) return c.json({ error: '환불 요청할 수 없는 주문입니다.' }, 400);
  const r = await c.env.DB.prepare('INSERT OR IGNORE INTO refund_requests (id,order_id,user_id,reason,created_at) VALUES (?,?,?,?,?)')
    .bind(uid(), o.id, c.get('user').id, String(reason || '').slice(0, 500), now()).run();
  if (!r.meta.changes) return c.json({ error: '이미 환불 요청이 접수되었습니다.' }, 409);
  await audit(c, 'refund.request', o.id, { reason: String(reason || '').slice(0, 200) });
  return c.json({ ok: true });
});

export default app;
