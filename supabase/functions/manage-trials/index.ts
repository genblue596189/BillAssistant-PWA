// egobay: deploy as Supabase Edge Function `manage-trials`.
// Secrets: SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY.
// Optional: EGOBAY_MANAGE_ALLOWED_ORIGINS (comma-separated exact origins;
// unset keeps historical CORS '*' for compatibility - set it on new sites).
// Never place the service-role key in index.html or browser storage.
// Governance (launch batch C): mutating actions write public.audit_logs
// BEFORE the mutation (attempt) and after success (ok). If the attempt
// audit cannot be written the mutation is refused (fail closed). Audit
// rows never contain passwords, e-mail addresses or display names.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { auditRow, corsHeaders, isValidPassword, readJsonBody } from '../_shared/platform-guard.ts';

Deno.serve(async (request) => {
  const cors = corsHeaders(request.headers.get('origin') || '', Deno.env.get('EGOBAY_MANAGE_ALLOWED_ORIGINS'));
  const respond = (status: number, body: unknown) => new Response(JSON.stringify(body), {
    status, headers: { ...(cors || {}), 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
  if (!cors) return respond(403, { error: '此來源未開放' });
  if (request.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (request.method !== 'POST') return respond(405, { error: '只接受 POST' });
  const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token) return respond(401, { error: '請先登入' });
  const url = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !anonKey || !serviceKey) return respond(500, { error: '伺服端尚未設定金鑰' });

  const authClient = createClient(url, anonKey, { auth: { persistSession: false } });
  const adminClient = createClient(url, serviceKey, { auth: { persistSession: false } });
  const { data: identity, error: authError } = await authClient.auth.getUser(token);
  if (authError || !identity.user) return respond(401, { error: '登入憑證無效' });
  const { data: operator, error: operatorError } = await adminClient.from('platform_operators')
    .select('user_id').eq('user_id', identity.user.id).maybeSingle();
  if (operatorError) return respond(500, { error: '無法核對平台權限' });
  if (!operator) return respond(403, { error: '只有平台管理者可以建立試用院所' });

  const audit = async (action: string, tenantId: string | null, targetUserId: string | null, result: 'attempt' | 'ok', detail?: Record<string, unknown>) => {
    const { error } = await adminClient.from('audit_logs').insert(auditRow({
      source: 'manage_trials', action, actorId: identity.user.id,
      tenantId, targetUserId, result, detail }));
    if (error) console.error(JSON.stringify({ event: 'EGOBAY_AUDIT_WRITE_FAILED', source: 'manage_trials', action, result }));
    return !error;
  };
  const auditBlocked = () => respond(503, { error: '稽核紀錄無法寫入，已停止本次操作，請聯絡平台管理者' });
  let payload: Record<string, unknown>;
  try { payload = await readJsonBody(request); }
  catch { return respond(400, { error: '資料格式不正確或內容過大' }); }
  if (['demo-list','demo-stop','demo-reset'].includes(String(payload.action))) {
    const action = String(payload.action).slice(5);
    const tenant = action === 'list' ? null : String(payload.tenant_id || '');
    if (action !== 'list' && (!tenant || !/^[0-9a-f-]{36}$/i.test(tenant))) return respond(400,{error:'無效院所'});
    if (tenant && !await audit('demo-'+action,tenant,null,'attempt')) return auditBlocked();
    const {data,error}=await adminClient.rpc('demo29',{p_operator_id:identity.user.id,p_action:action,p_tenant:tenant});
    if(error || !data) return respond(409,{error:'請確認示範功能與院所狀態'});
    if(tenant) await audit('demo-'+action,tenant,null,'ok');
    return respond(200,data);
  }
  if (payload.action === 'status') return respond(200, { authorized: true });
  if (payload.action === 'list') {
    const { data: trials, error } = await adminClient.from('clinic_trials')
      .select('tenant_id, expires_at, created_at').order('created_at', { ascending: false }).limit(200);
    if (error) return respond(500, { error: '無法讀取試用院所' });
    const clinics = await Promise.all((trials || []).map(async (item) => {
      const [settings, profile] = await Promise.all([
        adminClient.from('clinic_settings').select('clinic_name').eq('tenant_id', item.tenant_id).maybeSingle(),
        adminClient.from('user_profiles').select('user_id').eq('tenant_id', item.tenant_id)
          .eq('role', 'admin').order('created_at', { ascending: true }).limit(1).maybeSingle(),
      ]);
      const user = profile.data?.user_id
        ? await adminClient.auth.admin.getUserById(profile.data.user_id) : null;
      return { ...item, clinic_name: settings.data?.clinic_name || '未命名醫院',
        admin_email: user?.data.user?.email || '' };
    }));
    return respond(200, { clinics, more: (trials || []).length === 200 });
  }
  if (payload.action === 'extend' || payload.action === 'suspend' || payload.action === 'reset-password') {
    const tenantId = String(payload.tenant_id || '');
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(tenantId))
      return respond(400, { error: '試用院所代碼不正確' });
    const { data: trial, error: lookupError } = await adminClient.from('clinic_trials')
      .select('tenant_id, expires_at').eq('tenant_id', tenantId).maybeSingle();
    if (lookupError) return respond(500, { error: '查詢試用期限失敗' });
    if (!trial) return respond(404, { error: '找不到試用院所' });
    if (payload.action === 'reset-password') {
      const password = String(payload.password || '');
      if (!isValidPassword(password)) return respond(400, { error: '密碼需 8 至 72 字元' });
      const { data: profile, error: profileError } = await adminClient.from('user_profiles')
        .select('user_id').eq('tenant_id', tenantId).eq('role', 'admin')
        .order('created_at', { ascending: true }).limit(1).maybeSingle();
      if (profileError || !profile) return respond(404, { error: '找不到此試用院所管理者' });
      if (!await audit('reset-password', tenantId, profile.user_id, 'attempt')) return auditBlocked();
      const updated = await adminClient.auth.admin.updateUserById(profile.user_id, { password });
      if (updated.error) return respond(500, { error: '重設密碼失敗，請稍後再試' });
      const auditOk = await audit('reset-password', tenantId, profile.user_id, 'ok');
      return respond(200, { ok: true, ...(auditOk ? {} : { audit_warning: true }) });
    }
    let newExpiry: string;
    if (payload.action === 'suspend') newExpiry = new Date().toISOString();
    else {
      const days = Number(payload.days);
      if (!Number.isInteger(days) || days < 1 || days > 90)
        return respond(400, { error: '每次可延長 1 至 90 天' });
      newExpiry = new Date(Math.max(Date.now(), new Date(trial.expires_at).getTime())
        + days * 86_400_000).toISOString();
    }
    if (!await audit(String(payload.action), tenantId, null, 'attempt', { new_expires_at: newExpiry })) return auditBlocked();
    const { data: updated, error: updateError } = await adminClient.from('clinic_trials')
      .update({ expires_at: newExpiry }).eq('tenant_id', tenantId)
      .eq('expires_at', trial.expires_at).select('expires_at').maybeSingle();
    if (updateError) return respond(500, { error: '更新試用期限失敗' });
    if (!updated) return respond(409, { error: '期限已由其他操作變更，請重新整理清單再試' });
    const auditOk = await audit(String(payload.action), tenantId, null, 'ok', { new_expires_at: updated.expires_at });
    return respond(200, { ok: true, expires_at: updated.expires_at, ...(auditOk ? {} : { audit_warning: true }) });
  }
  const demo = payload.action === 'demo-create';
  if (!demo && payload.action !== 'create') return respond(400, { error: '不支援的操作' });

  const clinicName = String(payload.clinic_name || '').trim();
  const email = String(payload.email || '').trim().toLowerCase();
  const password = String(payload.password || '');
  const days = demo ? 7 : Number(payload.days);
  if (clinicName.length < 2 || clinicName.length > 80 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 ||
      !isValidPassword(password) || !Number.isInteger(days) || days < 1 || days > 90) {
    return respond(400, { error: '請填醫院名稱、有效 Email、8 至 72 字元密碼及 1 至 90 天試用期' });
  }
  if (!await audit('create', null, null, 'attempt', { days })) return auditBlocked();
  const created = await adminClient.auth.admin.createUser({ email, password, email_confirm: true });
  if (created.error || !created.data.user) {
    return respond(400, { error: '建立帳號失敗，請確認電子郵件是否已使用或格式不正確' });
  }
  const userId = created.data.user.id;
  const { data: trial, error: provisionError } = await adminClient.rpc(demo ? 'demo29' : 'platform_provision_trial', {
    p_operator_id: identity.user.id,
    p_user_id: userId,
    p_clinic_name: clinicName,
    ...(demo ? {p_action:'create'} : {p_days:days}),
  });
  if (provisionError || !trial?.tenant_id || !trial?.expires_at) {
    // The RPC is transactional; delete the newly-created Auth user if clinic
    // provisioning failed. Preserve a clear manual-cleanup signal if needed.
    const cleanup = await adminClient.auth.admin.deleteUser(userId);
    return respond(500, { error: cleanup.error
      ? '建立醫院失敗；請到 Authentication > Users 清理剛建立的帳號（User ID：' + userId + '）。'
      : '建立醫院失敗，已撤銷新帳號，請檢查院所資料後再試' });
  }
  const auditOk = await audit('create', trial.tenant_id, userId, 'ok', { days, expires_at: trial.expires_at });
  return respond(200, {
    ok: true, clinic_name: clinicName, email,
    tenant_id: trial.tenant_id, expires_at: trial.expires_at,
    ...(auditOk ? {} : { audit_warning: true }),
  });
});
