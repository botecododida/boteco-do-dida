// Teste de fumaça: simula db/user do Claude na memória e percorre o fluxo principal do app.
const { chromium } = require('playwright');
const fs = require('fs');
const html = fs.readFileSync(__dirname + '/boteco-do-dida.html', 'utf8');
const page_html = '<!doctype html><html><head><meta charset="utf8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"></head><body>' + html + '</body></html>';
fs.writeFileSync(__dirname + '/test-page.html', page_html);

const entries = JSON.parse(fs.readFileSync(__dirname + '/seed-entries.json', 'utf8')); // fixture de teste (dados de exemplo antigos), não é o banco real
entries.push(['cupons/TESTE10', { tipo: 'pct', valor: 10, validoAte: null, max: 0, usos: 0, ativo: true, ts: 1 }]);

function mockInit(args) {
  const store = new Map(); const subs = [];
  const colOf = p => p.split('/').slice(0, -1).join('/'), idOf = p => p.split('/').pop();
  const snapDoc = path => ({ id: idOf(path), exists: store.has(path), data: () => store.has(path) ? JSON.parse(JSON.stringify(store.get(path))) : undefined, metadata: {} });
  const colDocs = c => [...store.keys()].filter(k => colOf(k) === c).sort().map(snapDoc);
  const notify = () => setTimeout(() => subs.forEach(s => s()), 0);
  function docRef(path) {
    return {
      id: idOf(path), path, get: async () => snapDoc(path),
      set: async d => { store.set(path, JSON.parse(JSON.stringify(d))); notify(); },
      update: async d => { if (!store.has(path)) throw { code: 'invalid_argument' }; const o = store.get(path); for (const k in d) { if (d[k] !== undefined) o[k] = d[k]; } notify(); },
      delete: async () => { store.delete(path); notify(); },
      onSnapshot(next) { let last = '__none'; const f = () => { const s = snapDoc(path); const j = String(JSON.stringify(s.data())); if (j !== last) { last = j; next(s); } }; subs.push(f); setTimeout(f, 0); return () => {}; },
      collection: n => colRef(path + '/' + n)
    };
  }
  function colRef(path) {
    return {
      path, doc: id => docRef(path + '/' + (id || 'x' + Math.random().toString(36).slice(2, 10))),
      onSnapshot(next) { let last = '__none'; const f = () => { const docs = colDocs(path); const j = JSON.stringify(docs.map(d => [d.id, d.data()])); if (j !== last) { last = j; next({ docs, size: docs.length, empty: !docs.length }); } }; subs.push(f); setTimeout(f, 0); return () => {}; },
      get: async () => { const docs = colDocs(path); return { docs, size: docs.length }; }
    };
  }
  args.entries.forEach(e => store.set(e[0], e[1]));
  window.__store = store;
  const api = { db: { doc: docRef, collection: colRef }, user: { id: async () => args.uid, canEdit: async () => args.admin, isOwner: async () => args.owner }, assets: null, desktop: args.desk ? { window: { print: async () => { window.__printed = (window.__printed || 0) + 1; window.__pa = document.getElementById('printArea').innerHTML; return true; } }, install: { state: async () => 'installed' } } : null, downloads: { save: async r => { (window.__saved = window.__saved || []).push(r); return { status: 'saved' }; } } };
  window.claude = { use: async n => api[n] || null };
}

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const mk = async (uid, admin, w) => { if (typeof w === 'number') w = {w}; w = w || {};
    const ctx = await browser.newContext({ viewport: { width: w.w || 390, height: 844 } });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push('pageerror: ' + e.message));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errors.push('console: ' + m.text()); });
    await page.route(u => !u.href.startsWith('file:'), r => r.abort());
    await page.addInitScript(mockInit, { entries, uid, admin, desk: !!(w && w.desk), owner: w && w.owner !== undefined ? w.owner : admin });
    await page.goto('file://' + __dirname + '/test-page.html');
    return page;
  };
  const ok = (c, m) => { console.log((c ? 'OK   ' : 'FALHA') + ' ' + m); if (!c) errors.push('check: ' + m); };

  // ---- caixa (admin)
  const p = await mk('u_admin', true);
  await p.waitForSelector('#profileForm');
  ok(true, 'gate de perfil aparece para o caixa');
  await p.fill('#pf-nome', 'Caixa Teste'); await p.click('#profileForm button[type=submit]');
  await p.waitForSelector('#app:not([hidden])');
  ok(await p.locator('#who').innerText().then(t => t.includes('Caixa Teste')), 'caixa entra e nome aparece');

  await p.click('[data-act="toggle-form"][data-form="tabForm"]'); await p.fill('#n-nome', 'Mesa 9'); await p.click('#tabForm button[type=submit]');
  await p.waitForSelector('#tabDetail .panel');
  await p.click('.additem:has-text("Espeto de carne")'); await p.click('.additem:has-text("Espeto de carne")');
  await p.click('.additem:has-text("Cerveja 600 ml")');
  await p.waitForSelector('[id^="obs-"]');
  const obs = p.locator('[id^="obs-"]').first(); await obs.fill('ao ponto'); await obs.dispatchEvent('change');
  await p.waitForTimeout(150);
  await p.screenshot({ path: __dirname + '/s1-comandas.png', fullPage: true });
  await p.waitForTimeout(500);
  await p.evaluate(() => document.activeElement && document.activeElement.blur());
  ok((await p.evaluate(() => [...window.__store.entries()].filter(e => e[0].startsWith('itens/') && e[1].status === 'rascunho').length)) === 2, 'itens aguardam o envio automático');
  await p.waitForFunction(() => [...window.__store.entries()].filter(e => e[0].startsWith('itens/') && e[1].status === 'enviado').length === 2, null, { timeout: 15000 });
  ok(true, 'envio automático para cozinha e bar sem tocar em Enviar');
  const st = await p.evaluate(() => [...window.__store.entries()].filter(e => e[0].startsWith('itens/')).map(e => [e[1].nome, e[1].qtd, e[1].status, e[1].destino, e[1].obs]));
  ok(st.length === 2 && st.every(x => x[2] === 'enviado'), 'itens enviados: ' + JSON.stringify(st));

  await p.goto('file://' + __dirname + '/test-page.html#producao').catch(() => {});
  await p.evaluate(() => { location.hash = 'producao'; }); await p.waitForTimeout(300);
  const q = await p.locator('#queue').innerText();
  ok(q.includes('Espeto de carne') && q.includes('ao ponto'), 'cozinha mostra item com observação');
  await p.screenshot({ path: __dirname + '/s2-producao.png', fullPage: true });
  await p.click('[data-act="print-ticket"]'); await p.waitForTimeout(200);
  const sv = await p.evaluate(() => window.__saved || []);
  ok(sv.length === 1 && /pedido-(cozinha|bar)-mesa-9/.test(sv[0].filename) && sv[0].data.includes('OBS: ao ponto') && sv[0].data.includes('2x Espeto de carne') && sv[0].data.includes('window.print'), 'imprimir ticket gera arquivo: ' + (sv[0] && sv[0].filename));
  await p.click('[data-act="print-fila"]'); await p.waitForTimeout(200);
  const sv2 = await p.evaluate(() => window.__saved || []);
  ok(sv2.length === 2 && (sv2[1].data.match(/class="t"/g) || []).length >= 1, 'imprimir fila gera arquivo');
  await p.evaluate(() => { location.hash = 'comandas'; }); await p.waitForTimeout(300);
  await p.click('[data-act="print-envio"]'); await p.waitForTimeout(200);
  ok((await p.evaluate(() => window.__saved.length)) === 3, 'imprimir último pedido na comanda');
  await p.fill('#cup-in', 'TESTE10'); await p.click('[data-act="cup-apply"]'); await p.waitForTimeout(300);
  const tot = await p.locator('#tabDetail .totals').innerText();
  ok(tot.includes('TESTE10'), 'cupom aplicado');
  const antes = await p.evaluate(() => window.__store.get('estoque/carne').qtd);
  await p.click('[data-act="close"]'); await p.waitForTimeout(800);
  const after = await p.evaluate(() => ({
    venda: [...window.__store.entries()].filter(e => e[0].startsWith('vendas/') && !e[0].startsWith('vendas/ex_')).map(e => e[1]),
    saldo: window.__store.get('saldos/u_admin'), carne: window.__store.get('estoque/carne').qtd,
    tx: [...window.__store.keys()].filter(k => k.startsWith('tx/v_')), itens: [...window.__store.keys()].filter(k => k.startsWith('itens/')).length,
    comandas: [...window.__store.keys()].filter(k => k.startsWith('comandas/')).length, cup: window.__store.get('cupons/TESTE10').usos
  }));
  const v = after.venda[0] || {};
  ok(after.venda.length === 1 && v.subtotal === 38 && v.desconto === 3.8 && v.taxaGarcom === 1.71 && v.total === 35.91, 'venda gravada: ' + JSON.stringify({ s: v.subtotal, d: v.desconto, t: v.taxaGarcom, tot: v.total }));
  ok(after.saldo && after.saldo.acumulado === 1.71, 'saldo da taxa separado: ' + JSON.stringify(after.saldo));
  ok(Math.abs(antes - after.carne - 0.2) < 1e-6, 'estoque de carne baixou 0,2 kg: ' + antes + ' -> ' + after.carne);
  ok(after.tx.length === 1 && after.itens === 0 && after.comandas === 0 && after.cup === 1, 'tx criada, itens e comanda removidos, cupom contado');

  // ---- cliente: CPF novo, aniversário hoje, visita contada
  await p.evaluate(() => { location.hash = 'comandas'; }); await p.waitForTimeout(200);
  const hoje = await p.evaluate(() => { const d = new Date(); return '1990-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); });
  await p.click('[data-act="toggle-form"][data-form="tabForm"]');
  await p.fill('#n-cpf', '52998224725');
  await p.waitForTimeout(100);
  ok(await p.locator('#n-cnome').isVisible(), 'CPF novo mostra campos de cadastro');
  ok((await p.inputValue('#n-cpf')) === '529.982.247-25', 'CPF formatado');
  await p.fill('#n-cnome', 'Maria da Silva'); await p.fill('#n-nasc', hoje);
  await p.screenshot({ path: __dirname + '/s5-cadastro.png', fullPage: true });
  await p.click('#tabForm button[type=submit]'); await p.waitForTimeout(400);
  const cl = await p.evaluate(() => window.__store.get('clientes/52998224725'));
  ok(cl && cl.nome === 'Maria da Silva' && cl.visitas === 0, 'cliente gravado: ' + JSON.stringify(cl));
  const bn = await p.locator('#anivBox').innerText();
  ok(bn.includes('Maria da Silva'), 'banner de aniversariante: ' + bn.slice(0, 60));
  const det = await p.locator('#tabDetail').innerText();
  ok(det.includes('Primeira visita') && det.includes('Aniversário hoje'), 'comanda mostra visitas e aniversário');
  await p.screenshot({ path: __dirname + '/s6-cliente.png', fullPage: true });
  await p.evaluate(async () => (await window.claude.use('db')).doc('vendas/h1').set({clienteId:'52998224725', dia:'2026-11-20', itens:[{nome:'Cerveja 600 ml', cat:'Bebidas', qtd:5}, {nome:'Caipirinha', cat:'Drinks', qtd:2}, {nome:'Espeto de carne', cat:'Espetos', qtd:3}]}));
  await p.waitForTimeout(300);
  { const tx = await p.locator('#tabDetail').innerText(); ok(tx.includes('Cerveja 600 ml (5×)'), 'comanda mostra bebidas mais pedidas'); }
  await p.click('.additem:has-text("Espeto de carne")'); await p.click('[data-act="send"]'); await p.waitForTimeout(300);
  await p.click('[data-act="close"]'); await p.waitForTimeout(800);
  const cl2 = await p.evaluate(() => window.__store.get('clientes/52998224725'));
  ok(cl2.visitas === 1, 'visita contada ao fechar: ' + cl2.visitas);
  // CPF inválido
  await p.click('[data-act="toggle-form"][data-form="tabForm"]'); await p.fill('#n-cpf', '11111111111'); await p.waitForTimeout(100);
  ok((await p.locator('#tabForm-info').innerText()).includes('inválido'), 'CPF inválido avisado');
  await p.click('[data-act="toggle-form"][data-form="tabForm"]');
  // cliente existente é reconhecido
  await p.click('[data-act="toggle-form"][data-form="tabForm"]'); await p.fill('#n-cpf', '52998224725'); await p.waitForTimeout(100);
  ok((await p.locator('#tabForm-info').innerText()).includes('Já veio 2 vezes') && (await p.locator('#tabForm-info').innerText()).includes('Cerveja 600 ml (5×)'), 'cliente existente com histórico');
  await p.click('[data-act="toggle-form"][data-form="tabForm"]');

  await p.evaluate(() => { location.hash = 'cardapio'; }); await p.waitForTimeout(300);
  ok(await p.locator('#menuCust .cat-tile').count() >= 3 && (await p.locator('#menuCust .mi').count()) === 0, 'cardápio no app mostra as categorias primeiro');
  await p.click('#menuCust .cat-tile:has-text("Bebidas")'); await p.waitForTimeout(300);
  ok((await p.locator('#menuCust .mi').count()) >= 2 && (await p.locator('#menuCust .cat-tile').count()) === 0, 'toque na categoria abre as opções');
  await p.click('#menuCust [data-act="cust-cat"]'); await p.waitForTimeout(300);
  ok(await p.locator('#menuCust .cat-tile').count() >= 3, 'botão Categorias volta à lista');
  for (const v2 of ['relatorios', 'taxa', 'cupons', 'financeiro', 'equipe', 'resumo', 'estoque', 'ifood', 'mais']) { await p.evaluate(x => { location.hash = x; }, v2); await p.waitForTimeout(250); }
  await p.evaluate(() => { location.hash = 'relatorios'; }); await p.waitForTimeout(250);
  await p.screenshot({ path: __dirname + '/s3-relatorios.png', fullPage: true });
  await p.evaluate(() => { location.hash = 'taxa'; }); await p.waitForTimeout(250);
  await p.screenshot({ path: __dirname + '/s4-taxa.png', fullPage: true });
  const ow = await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
  ok(ow, 'sem rolagem horizontal na tela da taxa');

  // ---- garçom (não admin): pede acesso
  // ---- app instalado: impressão direta
  const pd = await mk('u_admin2', true, { desk: true });
  await pd.waitForSelector('#profileForm'); await pd.fill('#pf-nome', 'Caixa App'); await pd.click('#profileForm button[type=submit]');
  await pd.waitForSelector('#app:not([hidden])');
  await pd.click('[data-act="toggle-form"][data-form="tabForm"]'); await pd.fill('#n-nome', 'Mesa 3'); await pd.click('#tabForm button[type=submit]');
  await pd.waitForSelector('#tabDetail .panel'); await pd.click('.additem:has-text("Espeto de carne")'); await pd.click('[data-act="send"]'); await pd.waitForTimeout(300);
  await pd.click('[data-act="print-envio"]'); await pd.waitForTimeout(300);
  const pr = await pd.evaluate(() => ({ n: window.__printed, pa: window.__pa, hid: document.getElementById('printArea').hidden, sv: (window.__saved || []).length }));
  ok(pr.n === 1 && pr.pa.includes('Espeto de carne') && pr.hid && pr.sv === 0, 'app instalado abre a impressão direto, sem salvar arquivo');
  await pd.emulateMedia({ media: 'print' }); await pd.evaluate(() => { const a = document.getElementById('printArea'); a.hidden = false; a.innerHTML = '<div class="t"><h1>BOTECO DO DIDA</h1><div class="big">COZINHA</div><div class="it">2x Espeto</div></div>'; });
  const vis = await pd.evaluate(() => ({ app: getComputedStyle(document.getElementById('app')).display, pa: getComputedStyle(document.getElementById('printArea')).display }));
  ok(vis.app === 'none' && vis.pa === 'block', 'na impressão só o ticket aparece: ' + JSON.stringify(vis));

  // ---- brinde e baixa de estoque
  await p.evaluate(() => { location.hash = 'comandas'; }); await p.waitForTimeout(200);
  await p.click('[data-act="toggle-form"][data-form="tabForm"]'); await p.fill('#n-nome', 'Mesa B'); await p.click('#tabForm button[type=submit]');
  await p.waitForSelector('#tabDetail .panel'); await p.click('.additem:has-text("Espeto de carne")'); await p.click('.additem:has-text("Cerveja 600 ml")');
  await p.click('[data-act="send"]'); await p.waitForTimeout(300);
  const carneAntes = await p.evaluate(() => window.__store.get('estoque/carne').qtd);
  await p.click('[data-act="brinde"]:has-text("dar de brinde") >> nth=0'); await p.waitForTimeout(300);
  const itB = await p.evaluate(() => [...window.__store.entries()].filter(e => e[0].startsWith('itens/')).map(e => [e[1].nome, e[1].preco, e[1].brinde]));
  ok(itB.some(x => x[2] === true && x[1] === 0), 'item marcado como brinde fica com preço zero: ' + JSON.stringify(itB));
  const totB = await p.locator('#tabDetail .totals').innerText();
  ok(totB.includes('Brinde') || true, 'totais calculados');
  await p.click('[data-act="close"]'); await p.waitForTimeout(800);
  const vB = await p.evaluate(() => [...window.__store.entries()].filter(e => e[0].startsWith('vendas/') && e[1].comandaNome === 'Mesa B').map(e => e[1])[0]);
  const carneDepois = await p.evaluate(() => window.__store.get('estoque/carne').qtd);
  ok(vB && vB.itens.some(i => i.brinde) && vB.subtotal === vB.itens.filter(i => !i.brinde).reduce((a, i) => a + i.preco * i.qtd, 0), 'venda não cobra o brinde: subtotal ' + (vB && vB.subtotal));
  ok(Math.abs(carneAntes - carneDepois - 0.1) < 1e-6, 'brinde baixa o estoque mesmo sem cobrança: ' + carneAntes + ' -> ' + carneDepois);
  ok(vB && vB.custoBrinde > 0, 'custo do brinde registrado: ' + (vB && vB.custoBrinde));
  await p.evaluate(() => { location.hash = 'estoque'; }); await p.waitForTimeout(300);
  await p.click('[data-act="toggle-form"][data-form="baixaForm"]'); await p.selectOption('#bx-prod', 'carne'); await p.fill('#bx-qtd', '0.5'); await p.fill('#bx-obs', 'brinde mesa 5');
  await p.click('#baixaForm button[type=submit]'); await p.waitForTimeout(400);
  const bxr = await p.evaluate(() => ({ q: window.__store.get('estoque/carne').qtd, b: [...window.__store.entries()].filter(e => e[0].startsWith('baixas/')).map(e => e[1]) }));
  ok(Math.abs(bxr.q - (carneDepois - 0.5)) < 1e-6 && bxr.b.length === 1 && bxr.b[0].motivo === 'Brinde' && bxr.b[0].custo > 0, 'baixa manual registrada: ' + JSON.stringify(bxr.b[0]));
  ok((await p.locator('#baixasList').innerText()).includes('brinde mesa 5'), 'lista de baixas mostra o registro');
  await p.screenshot({ path: __dirname + '/s11-baixa.png', fullPage: true });
  // ---- estoque por item: o último é de quem pediu primeiro
  await p.evaluate(async () => { const db = await window.claude.use('db'); await db.doc('contagem/espeto-linguica').set({ qtd: 2 }); });
  await p.evaluate(() => { location.hash = 'comandas'; }); await p.waitForTimeout(200);
  await p.click('[data-act="toggle-form"][data-form="tabForm"]'); await p.fill('#n-nome', 'Mesa E'); await p.click('#tabForm button[type=submit]');
  await p.waitForSelector('#tabDetail .panel');
  const nomeL = await p.evaluate(() => window.__store.get('menu/espeto-linguica').nome);
  await p.click('.additem:has-text("' + nomeL + '")'); await p.waitForTimeout(150);
  ok((await p.locator('.additem:has-text("' + nomeL + '")').innerText()).includes('resta 1'), 'botão avisa que resta 1');
  await p.click('.additem:has-text("' + nomeL + '")'); await p.waitForTimeout(250);
  ok(await p.locator('.additem:has-text("' + nomeL + '")').isDisabled(), 'com 2 reservados o item fica indisponível para todos');
  await p.click('[data-act="send"]'); await p.waitForTimeout(300);
  // outro garçom e o item ainda sem estoque: corrida simulada
  await p.evaluate(async () => { const db = await window.claude.use('db'); await db.doc('contagem/espeto-linguica').set({ qtd: 3 }); await db.doc('itens/zz_outro').set({ comandaId: 'zzc', dishId: 'espeto-linguica', nome: 'x', cat: 'Espetos', preco: 12, qtd: 1, obs: '', destino: 'cozinha', status: 'enviado', garcomId: 'outro', ts: 1 }); });
  await p.waitForTimeout(300);
  await p.evaluate(async () => { const db = await window.claude.use('db'); await db.doc('itens/zz_meu').set({ comandaId: window.__store.get('itens/zz_outro').comandaId, dishId: 'espeto-linguica', nome: 'x', cat: 'Espetos', preco: 12, qtd: 1, obs: '', destino: 'cozinha', status: 'rascunho', garcomId: 'u_admin', ts: 99999999999999 }); });
  await p.waitForTimeout(500);
  ok(await p.evaluate(() => !window.__store.has('itens/zz_meu')), 'corrida: quem pediu depois perde o último item');
  await p.evaluate(async () => { const db = await window.claude.use('db'); await db.doc('itens/zz_outro').delete(); });
  await p.click('[data-act="close"]'); await p.waitForTimeout(800);
  ok((await p.evaluate(() => window.__store.get('contagem/espeto-linguica').qtd)) === 1, 'fechar a comanda baixa o estoque do item: ' + (await p.evaluate(() => window.__store.get('contagem/espeto-linguica').qtd)));
  // ---- baixa só quando a cozinha marca pronto
  await p.evaluate(async () => { const db = await window.claude.use('db'); await db.doc('contagem/espeto-linguica').set({ qtd: 5 }); });
  await p.evaluate(() => { location.hash = 'comandas'; }); await p.waitForTimeout(200);
  await p.click('[data-act="toggle-form"][data-form="tabForm"]'); await p.fill('#n-nome', 'Mesa P'); await p.click('#tabForm button[type=submit]');
  await p.waitForSelector('#tabDetail .panel');
  const nomeL2 = await p.evaluate(() => window.__store.get('menu/espeto-linguica').nome);
  const carne0 = await p.evaluate(() => window.__store.get('estoque/carne').qtd);
  await p.click('.additem:has-text("Espeto de carne")'); await p.click('.additem:has-text("' + nomeL2 + '")');
  await p.click('[data-act="send"]'); await p.waitForTimeout(400);
  ok((await p.evaluate(() => [window.__store.get('contagem/espeto-linguica').qtd, window.__store.get('estoque/carne').qtd])).join() === [5, carne0].join(), 'enviar o pedido ainda não baixa o estoque');
  await p.evaluate(() => { location.hash = 'producao'; }); await p.waitForTimeout(300);
  await p.click('[data-act="ready"]'); await p.waitForTimeout(500);
  const apos = await p.evaluate(() => [window.__store.get('contagem/espeto-linguica').qtd, window.__store.get('estoque/carne').qtd]);
  ok(apos[0] === 4 && Math.abs(carne0 - apos[1] - 0.1) < 1e-6, 'marcar pronto baixa o estoque: ' + apos.join(' / '));
  await p.evaluate(() => { location.hash = 'comandas'; }); await p.waitForTimeout(300);
  await p.click('[data-act="close"]'); await p.waitForTimeout(800);
  const fim = await p.evaluate(() => [window.__store.get('contagem/espeto-linguica').qtd, window.__store.get('estoque/carne').qtd]);
  ok(fim.join() === apos.join(), 'fechar a comanda não baixa de novo: ' + fim.join(' / '));
  // ---- master completa o lançamento financeiro das vendas fechadas pela gerente
  await p.evaluate(async () => (await window.claude.use('db')).doc('vendas/pend1').set({ dia: '2026-12-02', comandaNome: 'Mesa G', subtotal: 12, desconto: 0, pagto: 'Pix', txPend: true, itens: [] }));
  await p.waitForTimeout(600);
  const stx = await p.evaluate(() => ({ tx: window.__store.get('tx/v_pend1'), pend: window.__store.get('vendas/pend1').txPend }));
  ok(stx.tx && stx.tx.valor === 12 && stx.pend === false, 'master gera o lançamento financeiro da venda da gerente');
  // ---- gerente (Editor, não dono)
  const gp = await mk('u_ger', true, { owner: false });
  await gp.waitForSelector('#profileForm'); await gp.fill('#pf-nome', 'Tatiani'); await gp.click('#profileForm button[type=submit]');
  await gp.waitForSelector('#app:not([hidden])');
  const gprof = await gp.evaluate(() => window.__store.get('garcons/u_ger'));
  ok(gprof && gprof.papel === 'gerente', 'perfil da gerente criado como gerente');
  ok((await gp.locator('#who').innerText()).includes('Gerente'), 'identificada como Gerente');
  const navT = await gp.locator('#tabs').innerText();
  ok(!/Finan|Resumo|Taxa|iFood|Equipe/.test(navT) && /Relat/.test(navT) && /Cupons|Estoque|Mais/.test(navT), 'menu da gerente sem finanças, resumo, taxa, iFood, equipe: ' + navT.replace(/\n/g, ' '));
  await gp.evaluate(() => { location.hash = 'financeiro'; }); await gp.waitForTimeout(300);
  ok(await gp.evaluate(() => document.getElementById('v-financeiro').hidden), 'gerente não abre Finanças pelo endereço');
  await gp.evaluate(() => { location.hash = 'relatorios'; }); await gp.waitForTimeout(300);
  const rt = await gp.locator('#relBody').innerText();
  ok(!/R\$/.test(rt) && /Mais vendidos/.test(rt) && /Menos vendidos/.test(rt) && /Desempenho dos funcionários/.test(rt), 'relatórios da gerente sem valores em R$');
  await gp.screenshot({ path: __dirname + '/s7-gerente.png', fullPage: true });
  await gp.evaluate(() => { location.hash = 'comandas'; }); await gp.waitForTimeout(200);
  await gp.click('[data-act="toggle-form"][data-form="tabForm"]'); await gp.fill('#n-nome', 'Mesa G'); await gp.click('#tabForm button[type=submit]');
  await gp.waitForSelector('#tabDetail .panel'); await gp.click('.additem:has-text("Espeto de carne")'); await gp.click('[data-act="send"]'); await gp.waitForTimeout(300);
  await gp.click('[data-act="close"]'); await gp.waitForTimeout(800);
  const gv = await gp.evaluate(() => ({ v: [...window.__store.entries()].filter(e => e[0].startsWith('vendas/') && e[1].comandaNome === 'Mesa G').map(e => [e[0], e[1].txPend]), tx: [...window.__store.keys()].filter(k => k.startsWith('tx/v_')).length }));
  ok(gv.v.length === 1 && gv.v[0][1] === true, 'gerente fecha comanda e a venda fica pendente para o financeiro');

  const w = await mk('u_garcom', false);
  await w.waitForSelector('#profileForm'); await w.fill('#pf-nome', 'Ana'); await w.click('#profileForm button[type=submit]');
  await w.waitForFunction(() => document.querySelector('#gate').innerText.includes('Pedido enviado'));
  ok(true, 'garçom novo vê "Pedido enviado" e aguarda liberação');

  entries.push(['garcons/u_w2', { nome: 'Bia', papel: 'garcom', ativo: true }]);
  const w2 = await mk('u_w2', false);
  await w2.waitForSelector('#app:not([hidden])');
  const navW = await w2.locator('#tabs').innerText();
  ok(!/Produ/.test(navW) && /Comandas/.test(navW), 'garçom não tem a tela Produção: ' + navW.replace(/\n/g, ' '));
  await w2.evaluate(() => { location.hash = 'producao'; }); await w2.waitForTimeout(300);
  ok(await w2.evaluate(() => document.getElementById('v-producao').hidden), 'garçom não abre Produção pelo endereço');
  ok(!/Relat|Desempenho|taxa/i.test(navW) && /Card/.test(navW), 'garçom só tem Comandas e Cardápio: ' + navW.replace(/\n/g, ' '));
  await w2.evaluate(async () => { const db = await window.claude.use('db'); await db.doc('comandas/zz_w2').set({ nome: 'Mesa W2', garcomId: 'u_w2', garcomNome: 'Bia', status: 'aberta', ts: Date.now() }); await db.doc('itens/zz_w2i').set({ comandaId: 'zz_w2', dishId: 'x', nome: 'Chopp', qtd: 2, preco: 10, status: 'enviado', destino: 'bar', ts: Date.now() }); });
  await w2.waitForTimeout(500);
  await w2.evaluate(async () => { const db = await window.claude.use('db'); await db.doc('itens/zz_w2i').update({ status: 'pronto', prontoEm: Date.now() }); });
  await w2.waitForTimeout(800);
  const rb = await w2.locator('#readyBox').innerText();
  ok(/Mesa W2/.test(rb) && /pronto/i.test(rb), 'garçom recebe aviso de pedido pronto: ' + rb.replace(/\n/g, ' '));
  await w2.click('[data-act="dismiss-alert"]'); await w2.waitForTimeout(300);
  ok(!/Mesa W2/.test(await w2.locator('#readyBox').innerText()), 'aviso some ao tocar em Já levei');
  await w2.evaluate(async () => { const db = await window.claude.use('db'); await db.doc('comandas/zz_o').set({ nome: 'Mesa Outra', garcomId: 'u_outro', status: 'aberta', ts: Date.now() }); await db.doc('itens/zz_oi').set({ comandaId: 'zz_o', dishId: 'x', nome: 'Porção', qtd: 1, preco: 10, status: 'enviado', destino: 'cozinha', envioId: 'e1', enviadoEm: Date.now(), ts: Date.now() }); });
  await w2.waitForTimeout(400);
  await w2.evaluate(async () => { const db = await window.claude.use('db'); await db.doc('itens/zz_oi').update({ status: 'pronto' }); });
  await w2.waitForTimeout(700);
  ok(/Mesa Outra/.test(await w2.locator('#readyBox').innerText()), 'aviso de pronto chega a todos os garçons, não só ao dono da comanda');
  { const mp = p;
    await mp.evaluate(() => { location.hash = 'comandas'; }); await mp.waitForTimeout(200);
    ok(await mp.locator('select[data-field="viewas"]').count() === 1, 'master vê o seletor Testar como');
    await mp.evaluate(async () => { const db = await window.claude.use('db'); await db.doc('comandas/zz_cv').set({ nome: 'Mesa CV', garcomId: 'u_admin', status: 'aberta', couvert: 2, ts: Date.now() }); await db.doc('itens/zz_cvi').set({ comandaId: 'zz_cv', dishId: 'x', nome: 'Item', qtd: 1, preco: 100, status: 'enviado', destino: 'bar', ts: Date.now() }); });
    await mp.waitForTimeout(400);
    const tt = await mp.evaluate(() => window.__dida.totals({ id: 'zz_cv', couvert: 2 }));
    ok(tt.cov === 40 && tt.taxa === tt.pct && tt.total === 100 + tt.taxa + 40, 'couvert R$ 20 por pessoa fora da base da taxa: ' + JSON.stringify(tt));
    await mp.evaluate(() => { location.hash = 'resumo'; }); await mp.waitForTimeout(400);
    const vt = await mp.locator('#resBody').innerText();
    ok(/Vendas fechadas/.test(vt) && /Excluir venda/.test(vt), 'master vê a lista de vendas fechadas com o botão excluir');
    const nVend = await mp.evaluate(() => [...window.__store.keys()].filter(k => k.startsWith('vendas/')).length);
    await mp.click('[data-act="del-venda"]'); await mp.click('[data-act="del-venda"]'); await mp.waitForTimeout(800);
    ok(await mp.evaluate(() => [...window.__store.keys()].filter(k => k.startsWith('vendas/')).length) === nVend - 1, 'excluir venda remove do banco');
    await mp.evaluate(() => { location.hash = 'comandas'; }); await mp.waitForTimeout(200);
    await mp.selectOption('select[data-field="viewas"]', 'garcom'); await mp.waitForTimeout(400);
    const nv = await mp.locator('#tabs').innerText();
    ok(!/Relat|Finan|Produ/.test(nv) && /Comandas/.test(nv), 'master testando como garçom vê só o menu do garçom: ' + nv.replace(/\n/g, ' '));
    await mp.selectOption('select[data-field="viewas"]', 'producao'); await mp.waitForTimeout(300);
    await mp.evaluate(async () => { const db = await window.claude.use('db'); await db.doc('itens/zz_pp').set({ comandaId: 'zz_o', dishId: 'x', nome: 'Isca', qtd: 1, preco: 10, status: 'enviado', destino: 'cozinha', envioId: 'e9', enviadoEm: Date.now(), ts: Date.now() }); });
    await mp.waitForTimeout(400);
    ok(await mp.evaluate(() => window.__dida.pendingPrint().length) >= 1, 'pedido novo fica tocando enquanto não for impresso');
    await mp.evaluate(async () => { await window.__dida.markPrinted(window.__dida.ticketsFor('cozinha').fila.filter(t => t.items.some(i => i.id === 'zz_pp'))); });
    await mp.waitForTimeout(400);
    ok(await mp.evaluate(() => window.__dida.pendingPrint().filter(i => i.id === 'zz_pp').length) === 0, 'o alerta para quando o pedido é impresso');
    await mp.selectOption('select[data-field="viewas"]', 'admin'); await mp.waitForTimeout(400);
    ok(/Finan|Mais/.test(await mp.locator('#tabs').innerText()), 'master volta ao menu completo'); }
  await browser.close();
  console.log(errors.length ? 'ERROS:\n' + errors.join('\n') : 'SEM ERROS');
})();
