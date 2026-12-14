/* Teste do app de escala com um Supabase simulado que segue as mesmas regras do banco real.
   Rodar: node testes/teste-supabase.js   (precisa do Playwright instalado) */
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = process.argv[2] || path.join(__dirname, ".."), FAKE = path.join(__dirname, 'fake-supabase.js');
const URLSB = 'https://ztnfmzniarlyeyqxdrrh.supabase.co';
let ok = 0, falhas = 0;
function check(c, msg) { if (c) { ok++; console.log('  ok  ' + msg); } else { falhas++; console.log('FALHOU ' + msg); } }
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* "servidor" */
const S = { users: {}, acesso: new Set(), rows: new Map(), pages: [] };
const k = (c, i) => c + '|' + i;
function pode(uid) { return !!uid && S.acesso.has(uid); }
function broadcast(p) { S.pages.forEach(pg => pg.evaluate(x => window.__sbEvent && window.__sbEvent(x), p).catch(() => {})); }
function aplicar(uid, ops) {
  if (!pode(uid)) return { data: null, error: { code: '42501', message: 'sem_acesso' } };
  const ev = [];
  for (const op of ops) {
    const key = k(op.c, op.id), cur = S.rows.get(key);
    if (op.t === 'del') { if (cur) { S.rows.delete(key); ev.push({ eventType: 'DELETE', old: { col: op.c, id: op.id } }); } }
    else if (op.t === 'upd') { if (cur) { const d = Object.assign({}, cur, op.d); S.rows.set(key, d); ev.push({ eventType: 'UPDATE', new: { col: op.c, id: op.id, data: d } }); } }
    else { const d = Object.assign({}, cur || {}, op.d); S.rows.set(key, d); ev.push({ eventType: cur ? 'UPDATE' : 'INSERT', new: { col: op.c, id: op.id, data: d } }); }
  }
  setTimeout(() => ev.forEach(broadcast), 30);
  return { data: ops.length, error: null };
}
async function handle(method, a) {
  if (method === 'signUp') { if (S.users[a.email]) return { error: { message: 'exists' } }; S.users[a.email] = { id: 'u-' + Object.keys(S.users).length, pass: a.password }; return { error: null }; }
  if (method === 'signIn') { const u = S.users[a.email]; if (!u || u.pass !== a.password) return { error: { message: 'bad' } }; return { user: { id: u.id, email: a.email }, error: null }; }
  if (method === 'select') {
    if (!pode(a.uid)) return { data: [], error: null };
    const all = [...S.rows.entries()].sort().map(([key, data]) => { const [col, ...r] = key.split('|'); return { col, id: r.join('|'), data }; });
    return { data: all.slice(a.from, a.to + 1), error: null };
  }
  if (method === 'rpc') {
    if (a.name === 'tem_acesso') return { data: pode(a.uid), error: null };
    if (a.name === 'aplicar') return aplicar(a.uid, a.args.p_ops);
  }
  return { error: { message: 'desconhecido ' + method } };
}
function confirmar(body) {
  const t = body.p_token, at = body.p_at;
  if (!/^[0-9a-f]{32}$/.test(t) || !at || at.length > 30 || !S.rows.has(k('sends', t))) return false;
  if (!S.rows.has(k('confirms', t))) { S.rows.set(k('confirms', t), { at }); broadcast({ eventType: 'INSERT', new: { col: 'confirms', id: t, data: { at } } }); }
  return true;
}
const count = c => [...S.rows.keys()].filter(x => x.startsWith(c + '|')).length;

/* servidor de arquivos do app */
const srv = http.createServer((q, r) => {
  let f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0].split('#')[0]));
  if (f.endsWith('/')) f += 'index.html';
  fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'Content-Type': f.endsWith('.html') ? 'text/html; charset=utf-8' : f.endsWith('.js') ? 'text/javascript' : 'application/octet-stream' }); r.end(b); });
}).listen(0);
const BASE = 'http://localhost:' + srv.address().port + '/';

async function phone(browser, seed) {
  const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
  await ctx.route('**/vendor/supabase-2.120.0.js', r => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(FAKE, 'utf8') }));
  await ctx.route('https://fonts.googleapis.com/**', r => r.fulfill({ contentType: 'text/css', body: '' }));
  await ctx.route(URLSB + '/rest/v1/rpc/confirmar_escala', async r => {
    const res = confirmar(JSON.parse(r.request().postData()));
    r.fulfill({ contentType: 'application/json', body: JSON.stringify(res) });
  });
  await ctx.exposeBinding('__sb', (src, m, a) => handle(m, a));
  if (seed) await ctx.addInitScript(s => { if (!localStorage.getItem('botecoDida.v2')) { localStorage.setItem('botecoDida.v2', s); localStorage.setItem('botecoDida.v2.nuvem', 'uidAntigoDoFirebase'); } }, JSON.stringify(seed));
  const page = await ctx.newPage();
  page.on('pageerror', e => { falhas++; console.log('ERRO NA PÁGINA: ' + e.message); });
  page.on('dialog', d => d.accept());
  await page.goto(BASE);
  S.pages.push(page);
  return { ctx, page };
}
const status = p => p.locator('#cloud-status').textContent();
async function pessoas(p) { await sleep(400); await p.locator('nav').getByText('Pessoas', { exact: true }).click(); }
async function login(p, email, pass, criar) {
  await pessoas(p);
  await p.getByRole('button', { name: 'Conectar este celular' }).click();
  await sleep(450);
  await p.locator('input[type=email]').fill(email);
  await p.locator('input[type=password]').fill(pass);
  await p.getByRole('button', { name: criar ? 'Primeira vez: criar a conta' : 'Entrar', exact: true }).click();
}
async function local(p) { return p.evaluate(() => JSON.parse(localStorage.getItem('botecoDida.v2'))); }

(async () => {
  const hoje = new Date(); const iso = d => d.toISOString().slice(0, 10);
  const d1 = iso(new Date(hoje - 3 * 864e5)), d2 = iso(new Date(hoje - 2 * 864e5));
  const tok = 'a'.repeat(32), tok2 = 'b'.repeat(32);
  const seed = {
    people: [{ id: 'p1', name: 'Maria Silva', phone: '11999990000', rate: 150, pix: 'x', role: 'Garçom', active: true, createdAt: '2026-11-01T10:00:00Z' },
             { id: 'p2', name: 'João Souza', phone: '11999990001', rate: 120, pix: '', role: '', active: true, createdAt: '2026-11-02T10:00:00Z' }],
    entries: [{ id: d1 + '_p1', personId: 'p1', date: d1, role: 'Garçom', value: 150, status: 'escalado', paid: true, paidAt: d2, createdAt: '2026-12-01T10:00:00Z' },
              { id: d2 + '_p2', personId: 'p2', date: d2, role: '', value: 120, status: 'escalado', paid: false, paidAt: null, createdAt: '2026-12-02T10:00:00Z' }],
    discounts: [{ id: 'x1', kind: 'desconto', personId: 'p1', date: d2, reason: 'Vale', value: 20, paid: false, paidAt: null, appliedQ: null, createdAt: '2026-12-02T11:00:00Z' }],
    sends: [{ id: tok, personId: 'p1', start: d1, sig: 's', createdAt: '2026-12-01T09:00:00Z' }, { id: tok2, personId: 'p2', start: d1, sig: 's', createdAt: '2026-12-01T09:00:01Z' }],
    confirms: [{ id: tok, at: '2026-12-01T12:00:00Z' }],
    cuts: ['2026-11-26', '2026-12-06'], functions: ['Garçom', 'Cozinha'], settings: { lastBackup: null }
  };
  const browser = await chromium.launch();

  console.log('1. Celular A (com os dados) entra numa conta ainda não liberada');
  const A = await phone(browser, seed);
  await pessoas(A.page);
  check((await status(A.page)).includes('não está conectado'), 'depois da atualização pede para conectar de novo');
  await login(A.page, 'botecododida@gmail.com', 'senha123', true);
  await sleep(300);
  check(!!S.users['botecododida@gmail.com'], 'conta criada pelo app');
  await login(A.page, 'botecododida@gmail.com', 'senha123', false);
  await sleep(500);
  check((await status(A.page)).includes('ainda não tem acesso'), 'conta sem liberação: aviso "' + await status(A.page) + '"');
  check(S.rows.size === 0, 'nada foi gravado sem liberação');
  check((await local(A.page)).people.length === 2, 'dados do celular continuam lá');

  console.log('2. Conta liberada: o celular A leva tudo para a nuvem');
  S.acesso.add(S.users['botecododida@gmail.com'].id);
  await A.page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await sleep(800);
  check((await status(A.page)).includes('Conectado. Os celulares estão sincronizados.'), 'status: ' + await status(A.page));
  check(count('people') === 2 && count('entries') === 2 && count('discounts') === 1 && count('sends') === 2 && count('confirms') === 1 && count('config') === 1,
    'nuvem tem 2 pessoas, 2 dias, 1 desconto, 2 envios, 1 OK e a configuração');
  check(S.rows.get(k('entries', d1 + '_p1')).paid === true, 'dia pago continua pago');
  check(JSON.stringify(S.rows.get(k('config', 'geral')).cuts) === JSON.stringify(seed.cuts), 'fechamentos (26/11 e 06/12) foram junto');
  const la = await local(A.page);
  check(la.people.length === 2 && la.entries.length === 2 && la.confirms.length === 1, 'dados do celular A continuam iguais');

  console.log('3. Celular B (vazio) entra e recebe tudo');
  const B = await phone(browser, null);
  await login(B.page, 'botecododida@gmail.com', 'senha123', false);
  await sleep(800);
  const lb = await local(B.page);
  check(lb.people.length === 2 && lb.entries.length === 2 && lb.discounts.length === 1 && lb.cuts.length === 2, 'celular B recebeu pessoas, dias, desconto e fechamentos');
  check((await status(B.page)).includes('Conectado'), 'celular B conectado');

  console.log('4. Cadastro no celular A aparece no B na hora');
  await pessoas(A.page);
  await A.page.getByRole('button', { name: 'Nova pessoa' }).click(); await sleep(450);
  await A.page.getByPlaceholder('Ex: Maria Silva').fill('Ana Teste');
  await A.page.getByPlaceholder('Ex: 150,00').fill('100');
  await A.page.getByRole('button', { name: 'Cadastrar' }).click();
  await sleep(600);
  check(count('people') === 3, 'Ana foi para a nuvem');
  check((await local(B.page)).people.some(p => p.name === 'Ana Teste'), 'Ana apareceu no celular B');
  check((await B.page.locator('body').textContent()).includes('Ana Teste'), 'Ana aparece na tela do B');

  console.log('5. Celular B sem internet cadastra; volta a internet e envia');
  await B.ctx.setOffline(true); await B.page.evaluate(() => { window.__offline = true; window.dispatchEvent(new Event('offline')); });
  await pessoas(B.page);
  await B.page.getByRole('button', { name: 'Nova pessoa' }).click(); await sleep(450);
  await B.page.getByPlaceholder('Ex: Maria Silva').fill('Pedro Offline');
  await B.page.getByPlaceholder('Ex: 150,00').fill('90');
  await B.page.getByRole('button', { name: 'Cadastrar' }).click();
  await sleep(400);
  check((await status(B.page)).includes('Sem internet'), 'mostra "Sem internet": ' + await status(B.page));
  check(count('people') === 3, 'sem internet nada foi enviado');
  check((await local(B.page)).people.some(p => p.name === 'Pedro Offline'), 'Pedro ficou salvo no celular B');
  await B.ctx.setOffline(false); await B.page.evaluate(() => { window.__offline = false; window.dispatchEvent(new Event('online')); });
  await sleep(900);
  check(count('people') === 4, 'Pedro foi enviado quando a internet voltou');
  check((await local(A.page)).people.some(p => p.name === 'Pedro Offline'), 'Pedro apareceu no celular A');
  check((await status(B.page)).includes('Conectado'), 'B voltou a "Conectado"');

  console.log('6. Confirmação da escala (OK) sem login');
  const C = await phone(browser, null);
  const link = d => BASE + 'confirmar.html#' + Buffer.from(JSON.stringify(d)).toString('base64');
  await C.page.goto(link({ n: 'João', s: d1, d: [[d1, 'Garçom']], t: tok2 }));
  await C.page.locator('#ok').click();
  await sleep(400);
  check((await C.page.locator('#msg').textContent()).includes('Confirmado'), 'funcionário confirma: ' + await C.page.locator('#msg').textContent());
  check(S.rows.has(k('confirms', tok2)), 'OK gravado na nuvem');
  await sleep(300);
  check((await local(A.page)).confirms.some(c => c.id === tok2), 'OK apareceu no celular A');
  await C.page.goto(link({ n: 'Zé', s: d1, d: [[d1, '']], t: 'c'.repeat(32) }));
  await C.page.reload();
  await C.page.locator('#ok').click();
  await sleep(300);
  check((await C.page.locator('#msg').textContent()).includes('não está mais valendo'), 'link de escala que não foi enviada é recusado');
  check(!S.rows.has(k('confirms', 'c'.repeat(32))), 'nada gravado para link falso');

  console.log('7. Celular D com dados antigos diferentes entra: recebe os da nuvem');
  const D = await phone(browser, { ...seed, people: [seed.people[0]], entries: [], discounts: [], sends: [], confirms: [] });
  await login(D.page, 'botecododida@gmail.com', 'senha123', false);
  await sleep(800);
  check((await local(D.page)).people.length === 4, 'celular D ficou com as 4 pessoas da nuvem');
  check(count('people') === 4, 'nuvem não perdeu nada');

  console.log('8. Desconectar');
  await pessoas(D.page);
  await D.page.getByRole('button', { name: 'Desconectar este celular' }).click();
  await D.page.getByRole('button', { name: 'Confirmar?' }).click();
  await sleep(300);
  check((await status(D.page)).includes('não está conectado'), 'celular D desconectado');

  await browser.close(); srv.close();
  console.log('\n' + ok + ' ok, ' + falhas + ' falha(s)');
  process.exit(falhas ? 1 : 0);
})().catch(e => { console.log(e); process.exit(1); });
