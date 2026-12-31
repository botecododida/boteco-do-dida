// Teste da ponte com o Supabase (ponte.js), sem usar o Supabase de verdade.
// Um "Supabase de mentira" roda aqui no Node, com as MESMAS regras de acesso do banco
// (níveis 0 a 3 e regras por coleção), e dois aparelhos (master e garçom) usam o app ao mesmo tempo.
// Testa: login, pedido e liberação de acesso, tempo real entre aparelhos, queda de internet
// (alterações guardadas e enviadas depois), eventos perdidos e recusa do banco.
// Uso: node testes/teste-ponte.js   (precisa do Playwright)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const http = require('http');
const os = require('os');

const ROOT = path.resolve(__dirname, '..');
const OUT = process.env.SAIDA || fs.mkdtempSync(path.join(os.tmpdir(), 'teste-ponte-'));
const MENU = JSON.parse(fs.readFileSync(path.resolve(ROOT, '..', 'sistema-boteco', 'menu_all.json'), 'utf8'));

/* ---------- banco de mentira (mesmas regras do SQL) ---------- */
const REGRAS = { menu: [1, 2], estoque: [1, 1], contagem: [1, 1], config: [1, 3], garcons: [1, 3], vendas: [1, 2], saldos: [1, 2], repasses: [1, 3], tx: [3, 3], ifood: [3, 3], comandas: [1, 1], itens: [1, 1], clientes: [1, 1], pedidos_acesso: [2, 2], cupons: [2, 2], baixas: [2, 2], notas: [3, 3] };
const users = {}; const donos = new Set(); const docs = new Map(); const pages = new Map();
const K = (c, i) => c + '/' + i;
MENU.forEach(([id, d]) => docs.set(K('menu', id), { col: 'menu', id, data: d, v: 1 }));
docs.set(K('config', 'geral'), { col: 'config', id: 'geral', data: { nome: 'Boteco do Dida', taxaGarcom: 10, couvert: 20 }, v: 1 });
function nivel(uid) {
  if (!uid) return -1; if (donos.has(uid)) return 3;
  const g = docs.get(K('garcons', uid)); if (!g) return 0;
  if (g.data.ativo === false) return 0; return g.data.papel === 'gerente' ? 2 : 1;
}
const regra = (col, w) => (REGRAS[col] || [2, 2])[w ? 1 : 0];
const podeLer = (uid, col, id) => nivel(uid) >= regra(col, false) || ((col === 'pedidos_acesso' || col === 'garcons') && id === uid);
const podeEscrever = (uid, col, id) => nivel(uid) >= regra(col, true) || (col === 'pedidos_acesso' && id === uid);
const contagens = { rpc: 0, select: 0 };
const FALHAR = { select: 0 };

function broadcast(ev) {
  setTimeout(() => {
    for (const [page, st] of pages) {
      if (!st.sub || st.offline || page.isClosed()) continue;
      const rec = ev.eventType === 'DELETE' ? ev.old : ev.new;
      if (ev.eventType !== 'DELETE' && !podeLer(st.uid, rec.col, rec.id)) continue;
      page.evaluate(e => window.__rt && window.__rt(e), ev).catch(() => {});
    }
  }, 5);
}
const NET = { error: { message: 'TypeError: Failed to fetch' } };
function backend(page, op, a) {
  const st = pages.get(page) || {}; pages.set(page, st);
  if (st.offline && op !== 'sub') return NET;
  const uid = a.token ? a.token.replace('tok-', '') : null;
  st.uid = uid;
  if (op === 'signup') {
    if (users[a.email]) return { error: { message: 'User already registered' } };
    const id = 'uuid-' + Object.keys(users).length + '-' + Math.random().toString(36).slice(2, 8);
    users[a.email] = { id, password: a.password };
    return { session: { access_token: 'tok-' + id, user: { id, email: a.email } } };
  }
  if (op === 'login') {
    const u = users[a.email]; if (!u || u.password !== a.password) return { error: { message: 'Invalid login credentials' } };
    return { session: { access_token: 'tok-' + u.id, user: { id: u.id, email: a.email } } };
  }
  if (op === 'sub') { st.sub = !st.offline; return { ok: !st.offline }; }
  if (!uid) return { data: null, error: { code: '42501', message: 'not authenticated' } };
  if (op === 'select') {
    contagens.select++;
    if (FALHAR.select > 0 && a.f.col === 'menu' && !a.f.__single) { FALHAR.select--; return { data: null, error: { code: 'PGRST000', message: 'servidor reiniciando' } }; }
    const f = a.f; let rows = [...docs.values()].filter(r => r.col === f.col && (f.id === undefined || r.id === f.id) && podeLer(uid, r.col, r.id)).sort((x, y) => x.id < y.id ? -1 : 1);
    if (f.__single) return { data: rows[0] ? { data: rows[0].data, v: rows[0].v } : null, error: null };
    rows = rows.slice(f.__a || 0, (f.__b || 999) + 1);
    return { data: rows.map(r => ({ id: r.id, data: JSON.parse(JSON.stringify(r.data)), v: r.v })), error: null };
  }
  if (op === 'rpc') {
    contagens.rpc++;
    const { name, args } = a;
    if (name === 'meu_nivel') return { data: nivel(uid), error: null };
    const col = args.p_col, id = args.p_id, key = K(col, id), cur = docs.get(key);
    if (name === 'doc_set') {
      if (!podeEscrever(uid, col, id)) return { data: null, error: { code: '42501', message: 'new row violates row-level security policy' } };
      const v = cur ? cur.v + 1 : 1; const row = { col, id, data: args.p_data || {}, v }; docs.set(key, row);
      broadcast({ eventType: cur ? 'UPDATE' : 'INSERT', new: JSON.parse(JSON.stringify(row)) }); return { data: v, error: null };
    }
    if (name === 'doc_merge') {
      if (!cur || !podeLer(uid, col, id)) return { data: null, error: { code: 'P0002', message: 'not_found' } };
      if (!podeEscrever(uid, col, id)) return { data: null, error: { code: '42501', message: 'new row violates row-level security policy' } };
      cur.data = Object.assign({}, cur.data, args.p_patch || {}); cur.v++;
      broadcast({ eventType: 'UPDATE', new: JSON.parse(JSON.stringify(cur)) }); return { data: cur.v, error: null };
    }
    if (name === 'doc_del') {
      if (cur && podeEscrever(uid, col, id)) { docs.delete(key); broadcast({ eventType: 'DELETE', old: { col, id } }); }
      return { data: null, error: null };
    }
  }
  return { data: null, error: { message: 'op desconhecida ' + op } };
}

/* ---------- cliente de mentira (substitui vendor/supabase-*.js no navegador) ---------- */
const FAKE = `
window.supabase = { createClient: function (url, key, opts) {
  var SK = opts.auth.storageKey, cbs = [];
  function sess() { try { return JSON.parse(localStorage.getItem(SK) || 'null'); } catch (e) { return null; } }
  function be(op, a) { a = a || {}; a.token = (sess() || {}).access_token || null; return window.__be(op, a).catch(function () { return {error: {message: 'Failed to fetch'}}; }); }
  function thenable(p) { return {then: function (a, b) { return p().then(a, b); }}; }
  var auth = {
    getSession: async function () { return {data: {session: sess()}, error: null}; },
    onAuthStateChange: function (cb) { cbs.push(cb); return {data: {subscription: {unsubscribe: function () {}}}}; },
    signInWithPassword: async function (o) { var r = await be('login', o); if (r.error) return {data: {}, error: r.error}; localStorage.setItem(SK, JSON.stringify(r.session)); return {data: {session: r.session}, error: null}; },
    signUp: async function (o) { var r = await be('signup', o); if (r.error) return {data: {}, error: r.error}; localStorage.setItem(SK, JSON.stringify(r.session)); return {data: {session: r.session}, error: null}; },
    signOut: async function () { localStorage.removeItem(SK); cbs.forEach(function (cb) { cb('SIGNED_OUT', null); }); return {error: null}; },
    resetPasswordForEmail: async function () { return {error: null}; },
    updateUser: async function () { return {error: null}; }
  };
  function query() {
    var f = {}, o = {
      select: function () { return o; }, order: function () { return o; },
      eq: function (k, v) { f[k] = v; return o; },
      range: function (a, b) { f.__a = a; f.__b = b; return o; },
      maybeSingle: function () { f.__single = true; return o; },
      then: function (a, b) { return be('select', {f: f}).then(a, b); }
    };
    return o;
  }
  return {
    auth: auth,
    from: function () { return query(); },
    rpc: function (name, args) { return thenable(function () { return be('rpc', {name: name, args: args}); }); },
    channel: function () { var ch = {on: function (t, f, cb) { window.__rth = cb; return ch; }, subscribe: function (st) { window.__rtst = st; be('sub', {}).then(function (r) { st(r.ok ? 'SUBSCRIBED' : 'CHANNEL_ERROR'); }); return ch; }}; return ch; },
    functions: {invoke: async function (name, o) { window.__lerPedido = {name: name, body: o.body}; await new Promise(function (r) { setTimeout(r, 300); }); return {data: window.__lerResp || {ok: false, erro: 'sem_chave'}, error: null}; }},
    storage: {from: function (b) { return {
      upload: async function (id, blob, o) { window.__up = (window.__up || []).concat([{b: b, id: id, size: blob.size, tipo: o && o.contentType}]); return {data: {path: id}, error: null}; },
      createSignedUrl: async function (id) { return {data: {signedUrl: '/icon-192.png?f=' + encodeURIComponent(id)}, error: null}; },
      remove: async function (ids) { window.__rm = (window.__rm || []).concat(ids); return {error: null}; }}; }}
  };
}};
window.__rt = function (ev) { if (window.__rth) window.__rth(ev); };
`;

/* ---------- servidor local dos arquivos do app ---------- */
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  if (/\/vendor\/supabase-[^/]+\.js$/.test(u)) { res.writeHead(200, { 'content-type': TYPES['.js'] }); return res.end(FAKE); }
  const f = path.join(ROOT, u === '/' ? 'index.html' : u);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
});

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const BASE = 'http://127.0.0.1:' + server.address().port + '/';
  const browser = await chromium.launch();
  const errors = [];
  const ok = (c, m) => { console.log((c ? 'OK   ' : 'FALHA') + ' ' + m); if (!c) errors.push('check: ' + m); };
  async function device(nome) {
    const ctx = await browser.newContext({ viewport: { width: 400, height: 860 } });
    await ctx.exposeBinding('__be', (src, op, a) => backend(src.page, op, a));
    await ctx.route(u => !u.href.startsWith(BASE), r => r.abort());
    const page = await ctx.newPage();
    pages.set(page, {});
    page.on('pageerror', e => errors.push(nome + ' pageerror: ' + e.message));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errors.push(nome + ' console: ' + m.text()); });
    await page.goto(BASE);
    return { page, ctx };
  }
  async function offline(d, on) {
    const st = pages.get(d.page); st.offline = on;
    await d.ctx.setOffline(on);
    if (on) { st.sub = false; await d.page.evaluate(() => window.__rtst && window.__rtst('CHANNEL_ERROR')); }
    else { st.sub = true; await d.page.evaluate(() => window.__rtst && window.__rtst('SUBSCRIBED')); }
  }
  const backendItens = nome => [...docs.values()].filter(r => r.col === 'comandas' && r.data.nome === nome).map(c => [...docs.values()].filter(r => r.col === 'itens' && r.data.comandaId === c.id));
  async function waitFor(fn, ms, msg) { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await new Promise(r => setTimeout(r, 100)); } return false; }
  async function signup(p, email) {
    await p.waitForSelector('#loginBox');
    await p.click('[data-lg="criar"]'); await p.fill('#lg-mail', email); await p.fill('#lg-pass', 'senha123'); await p.click('#loginForm button[type=submit]');
  }

  try {
    // ---- master cria a conta e vira master
    const A = await device('master'); const a = A.page;
    ok(await a.locator('#loginBox').isVisible(), 'sem login aparece a tela de entrada');
    await a.screenshot({ path: OUT + '/p0-entrar.png' });
    await a.click('#loginForm button[type=submit]');
    ok((await a.locator('#lg-msg').innerText()).includes('e-mail'), 'entrar sem e-mail mostra aviso em português');
    await signup(a, 'dono@bar.com');
    await a.waitForSelector('#profileForm');
    ok((await a.locator('#profileForm button[type=submit]').innerText()).includes('Pedir acesso'), 'conta nova sem liberação só pode pedir acesso');
    donos.add(users['dono@bar.com'].id);
    await a.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await a.waitForLoadState('load'); await a.waitForSelector('#profileForm button:has-text("Entrar")', { timeout: 10000 });
    ok(true, 'depois de virar master o app recarrega sozinho com acesso total');
    await a.fill('#pf-nome', 'Dida'); await a.click('#profileForm button[type=submit]');
    await a.waitForSelector('#app:not([hidden])');
    ok((await a.locator('#who').innerText()).includes('Master'), 'master identificado: ' + (await a.locator('#who').innerText()).replace(/\n/g, ' '));
    ok(await a.locator('#who [data-act="sair"]').isVisible(), 'botão Sair no cabeçalho');

    // ---- garçom pede acesso e é liberado
    const B = await device('garcom'); const b = B.page;
    await signup(b, 'marcos@bar.com');
    await b.waitForSelector('#profileForm'); await b.fill('#pf-nome', 'Marcos'); await b.click('#profileForm button[type=submit]');
    await b.waitForSelector('#gate h2:has-text("Pedido enviado")');
    const uidB = users['marcos@bar.com'].id;
    ok(docs.has(K('pedidos_acesso', uidB)), 'pedido de acesso gravado no banco');
    ok(await b.evaluate(async () => { const db = await window.claude.use('db'); const s = await db.doc('menu/m-agua').get(); return !s.exists; }), 'sem liberação o garçom não lê o cardápio');
    await a.evaluate(() => { location.hash = 'equipe'; });
    await a.waitForSelector('[data-act="acc-ok"][data-papel="garcom"]');
    ok(await a.locator('[data-act="acc-ok"][data-papel="gerente"]').isVisible(), 'master pode liberar como gerente');
    await a.click('[data-act="acc-ok"][data-papel="garcom"]');
    await b.waitForSelector('#app:not([hidden])', { timeout: 15000 });
    ok(true, 'garçom liberado entra sozinho, sem recarregar à mão');
    ok((await b.locator('#tabs').innerText()).replace(/\n/g, ' ').trim() === 'Comandas Cardápio', 'garçom vê só Comandas e Cardápio');

    // ---- comanda em tempo real
    await b.click('[data-act="toggle-form"][data-form="tabForm"]'); await b.fill('#n-nome', 'Mesa 1'); await b.click('#tabForm button[type=submit]');
    await b.waitForSelector('#tabDetail .panel');
    await b.click('.additem:has-text("Espeto de frango")'); await b.click('.additem:has-text("Batata frita")');
    if (!await waitFor(() => (backendItens('Mesa 1')[0] || []).filter(i => i.data.status === 'enviado').length === 2, 4000)) { const s = b.locator('[data-act="send"]'); if (await s.count()) await s.first().click(); }
    ok(await waitFor(() => (backendItens('Mesa 1')[0] || []).filter(i => i.data.status === 'enviado').length === 2, 8000), 'pedido do garçom chega ao banco como enviado');
    await a.evaluate(() => { location.hash = 'producao'; });
    ok(await waitFor(async () => (await a.locator('#v-producao').innerText()).includes('Mesa 1'), 8000), 'a produção do master recebe o pedido em tempo real');

    // ---- queda de internet no celular do garçom
    await offline(B, true);
    await b.evaluate(() => { location.hash = 'comandas'; }); await b.waitForTimeout(200);
    await b.click('[data-act="toggle-form"][data-form="tabForm"]'); await b.fill('#n-nome', 'Mesa 2'); await b.click('#tabForm button[type=submit]');
    await b.waitForSelector('#tabDetail .panel');
    await b.click('.additem:has-text("Espeto de carne")');
    await b.waitForTimeout(1500);
    const s = b.locator('[data-act="send"]'); if (await s.count()) await s.first().click().catch(() => {});
    await b.waitForTimeout(800);
    ok((await b.locator('#v-comandas').innerText()).includes('Mesa 2'), 'sem internet a comanda aparece na tela do garçom');
    ok(backendItens('Mesa 2').length === 0, 'sem internet nada chegou ao banco ainda');
    const fila = await b.evaluate(() => JSON.parse(localStorage.getItem('dida_fila') || '[]').length);
    ok(fila > 0, 'alterações guardadas no aparelho: ' + fila);
    // reabrir o app ainda sem sinal com o banco (no celular, a cópia do app vem do aparelho)
    await B.ctx.setOffline(false); await b.reload(); await b.waitForSelector('#app:not([hidden])', { timeout: 15000 }).catch(() => {});
    ok(await b.evaluate(() => JSON.parse(localStorage.getItem('dida_fila') || '[]').length) === fila, 'a fila continua guardada mesmo fechando o app');
    ok(await b.evaluate(() => document.getElementById('gate').hidden || !/Pedido enviado|Como você/.test(document.getElementById('gate').innerText)), 'reabrindo sem banco o garçom continua liberado (nível guardado)');
    await offline(B, false);
    ok(await waitFor(() => (backendItens('Mesa 2')[0] || []).length === 1, 10000), 'internet voltou: a comanda e o item foram enviados');
    ok(await waitFor(async () => (await b.evaluate(() => JSON.parse(localStorage.getItem('dida_fila') || '[]').length)) === 0, 8000), 'fila vazia depois de enviar');
    ok(await waitFor(async () => (await a.locator('#v-producao').innerText()).includes('Mesa 2'), 8000), 'o master recebe o pedido feito sem internet');

    // ---- master fica sem internet e perde avisos: ao voltar, recarrega tudo
    await offline(A, true);
    await b.evaluate(async () => { const db = await window.claude.use('db'); await db.doc('comandas/zz-perdida').set({ nome: 'Mesa 3', garcomId: 'x', aberta: true, hora: '20:00' }); });
    await a.waitForTimeout(500);
    ok(!(await a.evaluate(() => document.body.innerText.includes('Mesa 3'))), 'master offline não recebeu a mudança');
    await offline(A, false);
    await a.evaluate(() => { location.hash = 'comandas'; });
    ok(await waitFor(async () => (await a.locator('#v-comandas').innerText()).includes('Mesa 3'), 8000), 'ao voltar a internet o master recebe o que perdeu');

    // ---- o banco recusa: garçom não muda preço
    const r = await b.evaluate(async () => { const db = await window.claude.use('db'); try { await db.doc('menu/m-agua').update({ preco: 1 }); return 'aceitou'; } catch (e) { return e.code; } });
    ok(r === 'permission-denied', 'garçom não consegue mudar o cardápio: ' + r);
    ok(docs.get(K('menu', 'm-agua')).data.preco === 5 && await b.evaluate(async () => (await (await window.claude.use('db')).doc('menu/m-agua').get()).data().preco) === 5, 'preço continua o mesmo no banco e na tela');
    const tx = await b.evaluate(async () => { const db = await window.claude.use('db'); try { await db.doc('tx/x1').set({ valor: 1 }); return 'aceitou'; } catch (e) { return e.code; } });
    ok(tx === 'permission-denied' && !docs.has(K('tx', 'x1')), 'garçom não grava no financeiro');

    // ---- notas de entrada e contas a pagar (só master)
    // ---- servidor reiniciando: uma leitura falha e depois volta com os mesmos dados
    FALHAR.select = 1;
    await a.evaluate(() => window.dispatchEvent(new Event('online')));
    ok(await waitFor(async () => /Sem conexão com os dados/.test(await a.locator('#banner').innerText()), 6000), 'leitura recusada pelo servidor mostra o aviso vermelho');
    ok(await waitFor(async () => !/Sem conexão com os dados/.test(await a.locator('#banner').innerText()), 45000), 'quando o servidor volta com os mesmos dados, o aviso some sozinho');
    ok(!(await b.locator('#tabs').innerText()).includes('Notas'), 'garçom não vê Notas de entrada');
    const nl = await b.evaluate(async () => { const db = await window.claude.use('db'); try { await db.doc('notas/zz').set({ forn: 'x' }); return 'aceitou'; } catch (e) { return e.code; } });
    ok(nl === 'permission-denied' && !docs.has(K('notas', 'zz')), 'garçom não grava notas');
    await a.evaluate(async () => { const db = await window.claude.use('db'); await db.doc('estoque/limao').set({ nome: 'Limão', cat: 'Hortifruti', un: 'kg', qtd: 2, min: 1, val: '2099-01-01', custo: 4 }); });
    await a.evaluate(() => { location.hash = 'mais'; });
    ok(await waitFor(async () => /Notas de entrada/.test(await a.locator('#moreGrid').innerText()) && /Contas a pagar/.test(await a.locator('#moreGrid').innerText()), 4000), 'master vê Notas de entrada e Contas a pagar em Mais');
    await a.evaluate(() => { location.hash = 'notas'; });
    await a.click('[data-act="nf-nova"]');
    await a.setInputFiles('#nfGalInput', path.join(ROOT, 'icon-512.png'));
    ok(await waitFor(async () => (await a.locator('#nfThumbs .nf-x').count()) === 1, 6000), 'foto da nota enviada e aparece no formulário');
    await a.click('#notaForm button[type=submit]');
    ok((await a.locator('#nfErr').innerText()).includes('fornecedor'), 'salvar sem fornecedor mostra aviso');
    await a.fill('#nf-forn', 'Atacadão'); await a.fill('#nf-num', '12345');
    const it = a.locator('#nfItens .nf-item');
    await it.nth(0).locator('[name="i-nome"]').fill('Cerveja lata'); await it.nth(0).locator('[name="i-qtd"]').fill('24'); await it.nth(0).locator('[name="i-valor"]').fill('72'); await it.nth(0).locator('[name="i-cat"]').selectOption('Bebidas');
    await a.click('[data-act="nf-item-add"]');
    await it.nth(1).locator('[name="i-nome"]').fill('limao'); await it.nth(1).locator('[name="i-qtd"]').fill('3'); await it.nth(1).locator('[name="i-valor"]').fill('9');
    ok(await it.nth(1).locator('[name="i-un"]').inputValue() === 'kg', 'item que já existe no estoque puxa a unidade (kg)');
    ok((await a.locator('#nfSoma').innerText()).includes('81'), 'mostra a soma dos itens');
    const v1 = await a.evaluate(() => { const d = new Date(); d.setDate(d.getDate() + 10); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); });
    await a.selectOption('#nf-forma', 'Boleto'); await a.selectOption('#nf-nparc', '3'); await a.fill('#nf-venc1', v1);
    ok(await a.locator('#nfParcelas .nf-parc').count() === 3, 'três parcelas geradas');
    const pv = await a.locator('#nfParcelas [name="p-valor"]').evaluateAll(xs => xs.map(x => x.value));
    ok(pv.join('|') === '27.00|27.00|27.00', 'parcelas dividem o total: ' + pv.join(', '));
    await a.screenshot({ path: OUT + '/p3-nota-form.png', fullPage: true });
    await a.click('#notaForm button[type=submit]');
    ok(await waitFor(() => [...docs.values()].some(r => r.col === 'notas'), 6000), 'nota gravada no banco');
    const nota = [...docs.values()].find(r => r.col === 'notas');
    ok(nota.data.fotos.length === 1 && nota.data.total === 81 && nota.data.itens.length === 2, 'nota guarda foto, total e itens');
    const ntx = () => [...docs.values()].filter(r => r.col === 'tx' && r.data.notaId === nota.id);
    ok(await waitFor(() => ntx().length === 3, 4000) && ntx().every(t => !t.data.pago && t.data.forma === 'Boleto') && ntx().reduce((s, t) => s + t.data.valor, 0) === 81, 'três contas a pagar criadas (R$ 81 no total)');
    const est = n => [...docs.values()].find(r => r.col === 'estoque' && r.data.nome === n);
    ok(await waitFor(() => est('Limão') && est('Limão').data.qtd === 5 && est('Limão').data.custo === 3, 4000), 'Limão já existia: estoque foi de 2 para 5 kg e custo atualizado');
    ok(est('Cerveja lata') && est('Cerveja lata').data.qtd === 24 && est('Cerveja lata').data.cat === 'Bebidas' && est('Cerveja lata').data.custo === 3, 'Cerveja lata entrou no estoque como item novo');
    ok(await waitFor(async () => (await a.locator('#nfList').innerText()).includes('Atacadão'), 4000), 'nota aparece na lista');
    await a.click('[data-act="nf-foto"]');
    ok(await waitFor(async () => /icon-192/.test(await a.locator('#fotoImg').getAttribute('src') || ''), 4000), 'Ver foto abre a foto da nota');
    await a.click('[data-act="foto-fechar"]');
    // nota já paga
    await a.click('[data-act="nf-nova"]');
    await a.fill('#nf-forn', 'Padaria'); await a.locator('#nfItens [name="i-nome"]').fill('Pão'); await a.locator('#nfItens [name="i-qtd"]').fill('10'); await a.fill('#nf-total', '15');
    await a.check('#nf-st-pago'); await a.selectOption('#nf-forma', 'Pix');
    ok(await a.locator('#nf-nparc').isHidden(), 'nota paga não pede parcelas');
    await a.click('#notaForm button[type=submit]');
    ok(await waitFor(() => [...docs.values()].some(r => r.col === 'tx' && /Padaria/.test(r.data.desc) && r.data.pago && r.data.forma === 'Pix' && r.data.valor === 15), 4000), 'nota paga vira despesa já paga (Pix)');
    // contas a pagar
    await a.evaluate(() => { location.hash = 'pagar'; });
    ok(await waitFor(async () => (await a.locator('#cpList .row').count()) === 3, 4000), 'Contas a pagar mostra as 3 parcelas');
    await a.click('[data-act="toggle-form"][data-form="contaForm"]');
    await a.fill('#cp-desc', 'Conta de luz'); await a.fill('#cp-valor', '350'); await a.selectOption('#cp-forma', 'Débito automático');
    await a.click('#contaForm button[type=submit]');
    ok(await waitFor(async () => (await a.locator('#cpList .row').count()) === 4 && (await a.locator('#cpStats').innerText()).includes('350'), 4000), 'conta avulsa entra e aparece em "Vencem hoje"');
    await a.screenshot({ path: OUT + '/p4-contas.png', fullPage: true });
    await a.locator('#cpList [data-act="cp-pay"]').first().click();
    ok(await waitFor(() => [...docs.values()].some(r => r.col === 'tx' && r.data.desc === 'Conta de luz' && r.data.pago), 4000), 'Marcar como paga grava o pagamento');
    await a.click('[data-act="cp-fil"][data-v="pagas"]');
    await a.locator('#cpList li', { hasText: 'Conta de luz' }).locator('[data-act="cp-unpay"]').click();
    ok(await waitFor(() => [...docs.values()].some(r => r.col === 'tx' && r.data.desc === 'Conta de luz' && !r.data.pago), 4000), 'desfazer pagamento volta para a pagar');
    // apagar nota
    await a.evaluate(() => { location.hash = 'notas'; });
    await a.click('[data-act="nf-fil"][data-v="todas"]');
    const rm = a.locator('#nfList li', { hasText: 'Atacadão' }).locator('[data-act="nf-rm"]');
    await rm.click(); ok(await waitFor(async () => (await rm.innerText()).includes('Toque de novo'), 2000), 'apagar nota pede confirmação');
    await rm.click();
    ok(await waitFor(() => !docs.has(K('notas', nota.id)) && ntx().length === 0, 4000), 'nota e suas contas apagadas');
    ok(est('Limão').data.qtd === 2 && est('Cerveja lata').data.qtd === 0, 'quantidades voltaram no estoque');
    ok(await a.evaluate(() => (window.__rm || []).length === 1), 'foto da nota apagada do arquivo');

    // ---- lançar pela foto (leitura automática simulada)
    await a.evaluate(() => { window.__lerResp = { ok: false, erro: 'sem_chave' }; });
    let fc = a.waitForEvent('filechooser');
    await a.click('[data-act="nf-foto-nova"]');
    await (await fc).setFiles(path.join(ROOT, 'icon-512.png'));
    ok(await waitFor(async () => /ainda não foi ligada/.test(await a.locator('#nfLendo').innerText()), 6000), 'Lançar pela foto: sem a chave, avisa e deixa preencher à mão');
    ok(await a.evaluate(() => window.__lerPedido && window.__lerPedido.name === 'ler-nota' && window.__lerPedido.body.fotos.length === 1 && window.__lerPedido.body.estoque.includes('Limão')), 'a leitura recebe a foto e os nomes do estoque');
    await a.evaluate(() => { window.__lerResp = { ok: true, dados: { legivel: true, tipo: 'nfe', fornecedor: 'Distribuidora Sol', cnpj: '12.345.678/0001-90', numero: '889', data: '2026-12-20', total: 150, situacao_pagamento: 'a_pagar', forma_pagamento: 'Boleto', data_pagamento: null,
      parcelas: [{ vencimento: '2027-01-19', valor: 70 }, { vencimento: '2027-02-18', valor: 80 }],
      itens: [{ nome: 'Limão', quantidade: 5, unidade: 'kg', valor_total: 30, categoria: 'Hortifruti' }, { nome: 'Refrigerante lata', quantidade: 24, unidade: 'un', valor_total: 120, categoria: 'Bebidas' }], observacao: null } }; });
    await a.click('#nfLerBtn');
    ok(await waitFor(async () => /Nota lida/.test(await a.locator('#nfLendo').innerText()), 6000), 'botão "Ler a foto e preencher" lê a nota');
    ok(await a.inputValue('#nf-forn') === 'Distribuidora Sol' && await a.inputValue('#nf-tipo') === 'nfe' && await a.inputValue('#nf-data') === '2026-12-20' && await a.inputValue('#nf-total') === '150.00', 'fornecedor, tipo, data e total preenchidos');
    ok(await a.isChecked('#nf-st-apagar') && await a.inputValue('#nf-forma') === 'Boleto', 'forma de pagamento lida da nota: Boleto, ainda vai ser paga');
    const pl = await a.locator('#nfParcelas .nf-parc').evaluateAll(xs => xs.map(x => x.querySelector('[name="p-venc"]').value + '=' + x.querySelector('[name="p-valor"]').value));
    ok(pl.join('|') === '2027-01-19=70.00|2027-02-18=80.00', 'vencimentos e valores das parcelas lidos da nota: ' + pl.join(', '));
    ok(await a.locator('#nfItens .nf-item').count() === 2, 'itens da nota preenchidos');
    await a.screenshot({ path: OUT + '/p5-nota-lida.png', fullPage: true });
    await a.click('#notaForm button[type=submit]');
    ok(await waitFor(() => [...docs.values()].some(r => r.col === 'notas' && r.data.forn === 'Distribuidora Sol' && r.data.lidaPorFoto === true), 6000), 'nota lida pela foto foi salva');
    ok(await waitFor(() => [...docs.values()].filter(r => r.col === 'tx' && /Distribuidora Sol/.test(r.data.desc) && !r.data.pago && r.data.forma === 'Boleto').length === 2, 4000), 'as 2 parcelas foram para Contas a pagar');
    ok(await waitFor(() => est('Limão').data.qtd === 7, 4000), 'itens lidos somaram no estoque (Limão 2 → 7 kg)');
    // cupom pago no Pix
    await a.evaluate(() => { window.__lerResp = { ok: true, dados: { legivel: true, tipo: 'cupom', fornecedor: 'Mercado Bom Preço', cnpj: null, numero: '4521', data: '2026-12-24', total: 42.5, situacao_pagamento: 'pago', forma_pagamento: 'Pix', data_pagamento: null, parcelas: [], itens: [{ nome: 'Gelo', quantidade: 5, unidade: 'kg', valor_total: 42.5, categoria: 'Outros' }], observacao: null } }; });
    fc = a.waitForEvent('filechooser');
    await a.click('[data-act="nf-foto-nova"]');
    await (await fc).setFiles(path.join(ROOT, 'icon-512.png'));
    ok(await waitFor(async () => /Nota lida/.test(await a.locator('#nfLendo').innerText()), 6000), 'Lançar pela foto lê sozinho depois de tirar a foto');
    ok(await a.isChecked('#nf-st-pago') && await a.inputValue('#nf-forma') === 'Pix' && await a.inputValue('#nf-pagoem') === '2026-12-24', 'cupom pago no Pix: marcado como já pago, com a data');
    await a.click('[data-act="nf-cancelar"]');
    ok(await a.locator('#notaForm').isHidden(), 'cancelar fecha sem salvar');

    // ---- PDF da nota: anexar, ler e abrir depois
    const PDF = { name: 'danfe-12345.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n') };
    await a.evaluate(() => { window.__lerResp = { ok: true, dados: { legivel: true, tipo: 'nfe', fornecedor: 'Ambev', cnpj: '07.526.557/0001-00', numero: '12345', data: '2026-12-28', total: 300, situacao_pagamento: 'a_pagar', forma_pagamento: 'Boleto', data_pagamento: null, parcelas: [{ vencimento: '2027-01-27', valor: 300 }], itens: [{ nome: 'Cerveja lata', quantidade: 100, unidade: 'un', valor_total: 300, categoria: 'Bebidas' }], observacao: null } }; });
    fc = a.waitForEvent('filechooser');
    await a.click('[data-act="nf-pdf-nova"]');
    await (await fc).setFiles(PDF);
    ok(await waitFor(async () => (await a.locator('#nfThumbs .nf-pdf').count()) === 1 && /danfe-12345/.test(await a.locator('#nfThumbs').innerText()), 6000), 'Lançar pelo PDF: o PDF aparece anexado com o nome');
    ok(await a.evaluate(() => { const u = (window.__up || []).slice(-1)[0]; return u && u.b === 'notas' && /\.pdf$/.test(u.id) && u.tipo === 'application/pdf'; }), 'PDF guardado como PDF no arquivo das notas');
    ok(await waitFor(async () => /Nota lida/.test(await a.locator('#nfLendo').innerText()), 6000), 'o PDF é lido sozinho e preenche o formulário');
    ok(await a.evaluate(() => /\.pdf$/.test(window.__lerPedido.body.fotos[0])), 'a leitura recebe o PDF');
    ok(await a.inputValue('#nf-forn') === 'Ambev' && await a.inputValue('#nf-forma') === 'Boleto' && await a.inputValue('#nf-venc1') === '2027-01-27', 'fornecedor, forma de pagamento e vencimento lidos do PDF');
    ok((await a.locator('#nfLerBtn').innerText()).includes('PDF'), 'botão diz "Ler o PDF de novo"');
    fc = a.waitForEvent('filechooser');
    await a.click('[data-act="nf-camera"]');
    await (await fc).setFiles(path.join(ROOT, 'icon-512.png'));
    ok(await waitFor(async () => (await a.locator('#nfThumbs .nf-x').count()) === 2, 6000), 'dá para ter foto e PDF na mesma nota');
    await a.screenshot({ path: OUT + '/p6-nota-pdf.png', fullPage: true });
    await a.click('#notaForm button[type=submit]');
    ok(await waitFor(() => [...docs.values()].some(r => r.col === 'notas' && r.data.forn === 'Ambev' && r.data.fotos.length === 2 && r.data.fotos.some(f => /\.pdf$/.test(f))), 6000), 'nota salva com o PDF e a foto');
    const li = a.locator('#nfList li', { hasText: 'Ambev' });
    ok(await waitFor(async () => await li.locator('[data-act="nf-pdf-ver"]').count() === 1 && await li.locator('[data-act="nf-foto"]').count() === 1, 4000), 'na lista aparecem "Ver foto" e "Abrir PDF"');
    const pop = a.context().waitForEvent('page');
    await li.locator('[data-act="nf-pdf-ver"]').click();
    const pg = await pop;
    ok(await waitFor(() => /\.pdf/.test(decodeURIComponent(pg.url())), 6000), 'Abrir PDF abre o arquivo numa nova aba');
    await pg.close();
    await li.locator('[data-act="nf-foto"]').click();
    ok(await waitFor(async () => /Foto 1 de 1/.test(await a.locator('#fotoInfo').innerText()), 4000), 'Ver foto mostra só a foto (o PDF não entra)');
    await a.click('[data-act="foto-fechar"]');

    // ---- sair
    await b.click('#who [data-act="sair"]');
    await b.waitForSelector('#loginBox', { timeout: 10000 });
    ok(true, 'Sair volta para a tela de entrada');
    await b.fill('#lg-mail', 'marcos@bar.com'); await b.fill('#lg-pass', 'errada1'); await b.click('#loginForm button[type=submit]');
    await b.waitForFunction(() => /incorretos/.test(document.getElementById('lg-msg').textContent));
    ok(true, 'senha errada mostra "E-mail ou senha incorretos."');
    await b.fill('#lg-pass', 'senha123'); await b.click('#loginForm button[type=submit]');
    await b.waitForSelector('#app:not([hidden])', { timeout: 10000 });
    ok(true, 'entra de novo com e-mail e senha');
    await a.screenshot({ path: OUT + '/p1-master.png' }); await b.screenshot({ path: OUT + '/p2-garcom.png' });
  } catch (e) { errors.push('exceção: ' + (e && e.stack || e)); }
  await browser.close(); server.close();
  console.log(errors.length ? 'ERROS:\n' + errors.join('\n') : 'SEM ERROS');
  console.log('capturas em ' + OUT);
  process.exit(errors.length ? 1 : 0);
})();
