// NHN KCP direct integration ("표준결제"), following developer.kcp.co.kr (Guide > 표준결제, API Reference > 거래등록/결제승인/결제취소):
//  PC:     load kcp_spay_hub.js, KCP_Pay_Execute_Web(order_info) -> m_Completepayment fills enc_data/enc_info -> form POSTs to our return URL
//  Mobile: server-side 거래등록 (trade/register.do) -> submit order_info to PayUrl's encodingFilter.jsp -> KCP POSTs to Ret_URL (our return URL)
//  Both:   our server calls 결제승인 (gw/enc/v1/payment) with the PG-API certificate, checks the amount, then grants.
// The payment window needs only KCP_SITE_CD. Approval needs KCP_CERT_INFO (PG-API certificate PEM); without it no payment is completed
// (authentication alone charges nothing) and the buyer is told card payment is not ready yet. Refunds need KCP_PRIVATE_KEY (unencrypted PKCS8 PEM)
// to sign kcp_sign_data; without it refund in the KCP partner console.
const MODES = {
  test: { script: 'https://testspay.kcp.co.kr/plugin/kcp_spay_hub.js', register: 'https://testsmpay.kcp.co.kr/trade/register.do', spl: 'https://stg-spl.kcp.co.kr' },
  prod: { script: 'https://spay.kcp.co.kr/plugin/kcp_spay_hub.js', register: 'https://smpay.kcp.co.kr/trade/register.do', spl: 'https://spl.kcp.co.kr' },
};
// our method -> [PC 12-digit pay_method, mobile pay_method, approval pay_type]
export const KCP_METHODS = { CARD: ['100000000000', 'CARD', 'PACA'], TRANSFER: ['010000000000', 'BANK', 'PABK'], MOBILE: ['000010000000', 'MOBX', 'PAMC'] };
export const KCP_PAY_METHODS = Object.fromEntries(Object.entries(KCP_METHODS).map(([k, v]) => [k, v[0]]));

export const kcpEnabled = (env) => !!env.KCP_SITE_CD; // shows the payment window
export const kcpCanApprove = (env) => !!(env.KCP_SITE_CD && env.KCP_CERT_INFO);
export function kcpConfig(env) {
  const mode = env.KCP_MODE === 'prod' ? 'prod' : 'test', m = MODES[mode];
  return {
    mode, script: m.script,
    register: env.KCP_REGISTER_URL || m.register,
    approve: env.KCP_APPROVE_URL || `${m.spl}/gw/enc/v1/payment`,
    cancel: env.KCP_CANCEL_URL || `${m.spl}/gw/mod/v1/cancel`,
  };
}
/** KCP order id (ordr_idxx, <= 50 chars): derived from our order UUID so it can be looked up again. */
export const kcpOrderId = (orderId) => 'K' + orderId.replace(/-/g, '').slice(0, 31);
const cert = (env) => String(env.KCP_CERT_INFO || '').replace(/\\n/g, '\n').trim();

async function post(url, body) {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json; charset=utf-8' }, body: JSON.stringify(body), signal: AbortSignal.timeout(15000) });
  const text = await r.text();
  try { return JSON.parse(text); } catch { throw new Error(`KCP non-JSON response (${r.status})`); }
}

/** Fields of the order_info form, PC or mobile. Result fields (res_cd, enc_data, ...) are filled in by KCP. */
export function kcpFields(env, { orderId, amount, goodName, payMethod, retUrl, buyer = {}, mobile = false, siteName = 'MockTest Lab' }) {
  const m = KCP_METHODS[payMethod] || KCP_METHODS.CARD;
  const common = { site_cd: env.KCP_SITE_CD, ordr_idxx: orderId, good_name: goodName.slice(0, 100), good_mny: String(amount), good_cd: '00', currency: '410',
    buyr_name: (buyer.name || '').slice(0, 40), buyr_mail: (buyer.email || '').slice(0, 100), quotaopt: '12',
    res_cd: '', res_msg: '', enc_data: '', enc_info: '', tran_cd: '' };
  return mobile
    ? { ...common, pay_method: m[1], shop_name: siteName, Ret_URL: retUrl }
    : { ...common, pay_method: m[0], site_name: siteName, shop_user_id: buyer.id || '', ret_pay_method: '', use_pay_method: '', ordr_chk: '', cash_yn: '', cash_tr_code: '', cash_id_info: '', good_expr: '0' };
}

/** Mobile step 1: 거래등록. Returns approval_key and PayUrl for the payment window. */
export async function kcpRegister(env, { orderId, amount, goodName, payMethod, retUrl, userAgent }) {
  const j = await post(kcpConfig(env).register, {
    site_cd: env.KCP_SITE_CD, ordr_idxx: orderId, good_mny: String(amount), good_name: goodName.slice(0, 100),
    pay_method: (KCP_METHODS[payMethod] || KCP_METHODS.CARD)[1], Ret_URL: retUrl, user_agent: userAgent || '',
  });
  if (j.Code !== '0000') throw new Error(`KCP 거래등록 실패: ${j.Message || JSON.stringify(j).slice(0, 120)}`);
  return { approvalKey: j.approvalKey, payUrl: j.PayUrl };
}
/** Where the mobile order_info form is submitted (per the guide: PayUrl's directory + /jsp/encodingFilter/encodingFilter.jsp). */
export const kcpMobileAction = (payUrl) => payUrl.substring(0, payUrl.lastIndexOf('/')) + '/jsp/encodingFilter/encodingFilter.jsp';

/** Server-side approval with what the window returned. Returns { ok, amount, tno, raw }. */
export async function kcpApprove(env, posted, { amount, payMethod }) {
  const j = await post(kcpConfig(env).approve, {
    site_cd: env.KCP_SITE_CD, kcp_cert_info: cert(env), enc_data: posted.enc_data, enc_info: posted.enc_info, tran_cd: posted.tran_cd,
    ordr_mony: String(amount), pay_type: (KCP_METHODS[payMethod] || KCP_METHODS.CARD)[2], ordr_no: posted.ordr_idxx, ordr_idxx: posted.ordr_idxx,
  });
  return { ok: j.res_cd === '0000', amount: Number(j.amount ?? NaN), tno: j.tno, raw: j };
}

/** kcp_sign_data = Base64(SHA256withRSA(site_cd^tno^mod_type)) with the PG-API private key (unencrypted PKCS8 PEM). */
async function signData(env, text) {
  const pem = String(env.KCP_PRIVATE_KEY || '').replace(/\\n/g, '\n');
  const der = Uint8Array.from(atob(pem.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '')), (ch) => ch.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(text)));
  return btoa(String.fromCharCode(...sig));
}
export const kcpCanCancel = (env) => !!(kcpCanApprove(env) && env.KCP_PRIVATE_KEY);
export async function kcpCancel(env, { tno, reason = '관리자 환불' }) {
  if (!kcpCanCancel(env)) return false; // refund in the KCP partner console instead
  const j = await post(kcpConfig(env).cancel, { site_cd: env.KCP_SITE_CD, tno, kcp_cert_info: cert(env), kcp_sign_data: await signData(env, `${env.KCP_SITE_CD}^${tno}^STSC`), mod_type: 'STSC', mod_desc: reason });
  return j.res_cd === '0000';
}
