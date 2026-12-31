/* Sistema Boteco do Dida: ponte entre o app e o Supabase.
   O app foi feito para o banco do claude.ai (window.claude.use('db'|'user'|...)). Este arquivo
   oferece a mesma interface em cima do Supabase, para que as telas não precisem mudar:
   - login com e-mail e senha (tela própria, antes de o app abrir);
   - db.collection(nome).onSnapshot / db.doc('col/id').get|set|update|delete|onSnapshot;
   - tempo real: todas as mudanças chegam por um canal só, e as coleções são recarregadas
     sempre que a conexão volta (assim nada se perde quando o sinal cai);
   - internet fraca: cada alteração entra numa fila guardada no aparelho e aparece na hora na
     tela; a fila é enviada na ordem assim que a internet volta;
   - papéis: o nível (0 sem acesso, 1 equipe, 2 gerente, 3 master) vem do banco (meu_nivel).
   Nos testes automáticos (window.claude já existe) este arquivo não faz nada. */
(function () {
  'use strict';
  if (window.claude) return;
  var CFG = window.SUPA_CFG || {};
  var QKEY = 'dida_fila', NKEY = 'dida_nivel';
  var LOGO = (function () { var i = document.querySelector('#gate .mark img'); return i ? i.src : ''; });

  /* ---------- utilidades ---------- */
  function clone(o) { return o === undefined ? undefined : JSON.parse(JSON.stringify(o)); }
  function randId() { var c = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789', s = ''; var a = new Uint8Array(20); (window.crypto || window.msCrypto).getRandomValues(a); for (var i = 0; i < 20; i++) s += c[a[i] % 62]; return s; }
  function split(path) { var p = String(path).split('/'); return {col: p[0], id: p.slice(1).join('/')}; }
  function isNet(e) {
    if (!navigator.onLine) return true;
    if (!e) return false;
    var m = String(e.message || e.details || e || ''), st = e.status || 0;
    return /fetch|network|load failed|timeout|aborted|offline/i.test(m) || st === 0 && !e.code || (st >= 502 && st <= 504) || st === 408;
  }
  function errCode(e) {
    if (!e) return 'erro';
    if (e.code === '42501' || /row-level security|permission/i.test(e.message || '')) return 'permission-denied';
    if (e.code === 'P0002' || /not_found/.test(e.message || '')) return 'not-found';
    return e.code || 'erro';
  }

  var sb = null, me = null, nivel = 0, started = false;
  try { sb = window.supabase.createClient(CFG.url, CFG.key, {auth: {persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'dida-sessao'}}); } catch (e) { sb = null; }

  /* ---------- dados em memória ---------- */
  // S[col] = {rows: {id: {data, v}}, loaded, loading, buf: [], subs: []}
  var S = {};
  var queue = [];
  try { queue = JSON.parse(localStorage.getItem(QKEY) || '[]') || []; } catch (e) { queue = []; }
  var waiters = {}; // n -> {resolve, reject}
  function saveQueue() { try { localStorage.setItem(QKEY, JSON.stringify(queue)); } catch (e) {} }
  function C(col) { return S[col] || (S[col] = {rows: {}, loaded: false, fresh: false, loading: null, buf: [], subs: [], err: null}); }

  /* cópia dos dados no aparelho (IndexedDB): o app abre com os últimos dados mesmo sem internet */
  var IDB = null, saveT = {};
  function idb() {
    if (IDB) return IDB;
    IDB = new Promise(function (res) {
      try {
        var r = indexedDB.open('sistema-boteco', 1);
        r.onupgradeneeded = function () { r.result.createObjectStore('cols'); };
        r.onsuccess = function () { res(r.result); }; r.onerror = function () { res(null); };
      } catch (e) { res(null); }
    });
    return IDB;
  }
  async function cacheLoad(uid) {
    var d = await idb(); if (!d) return {};
    return new Promise(function (res) {
      var out = {};
      try {
        var rq = d.transaction('cols', 'readonly').objectStore('cols').openCursor();
        rq.onsuccess = function () { var c = rq.result; if (!c) return res(out); var k = String(c.key); if (k.indexOf(uid + '|') === 0) out[k.slice(uid.length + 1)] = c.value; c.continue(); };
        rq.onerror = function () { res(out); };
      } catch (e) { res(out); }
    });
  }
  function cacheSave(col) {
    if (!me || saveT[col]) return;
    saveT[col] = setTimeout(async function () {
      saveT[col] = null;
      var d = await idb(); if (!d || !S[col] || !S[col].fresh) return;
      try { d.transaction('cols', 'readwrite').objectStore('cols').put(S[col].rows, me.id + '|' + col); } catch (e) {}
    }, 1500);
  }
  function cacheClear() { try { indexedDB.deleteDatabase('sistema-boteco'); } catch (e) {} }

  function applyOp(map, op) {
    if (op.op === 'set') map[op.id] = clone(op.data);
    else if (op.op === 'merge') { if (map[op.id]) { var o = Object.assign({}, map[op.id]); for (var k in op.data) o[k] = clone(op.data[k]); map[op.id] = o; } }
    else if (op.op === 'del') delete map[op.id];
  }
  function view(col) {
    var c = C(col), map = {};
    for (var id in c.rows) map[id] = c.rows[id].data;
    queue.forEach(function (op) { if (op.col === col) applyOp(map, op); });
    return map;
  }
  function docSnap(id, data) { return {id: id, exists: data !== undefined, data: function () { return clone(data); }, metadata: {}}; }
  function colSnap(map) {
    var ids = Object.keys(map).sort(), docs = ids.map(function (id) { return docSnap(id, map[id]); });
    return {docs: docs, size: docs.length, empty: !docs.length};
  }

  var dirty = {}, notifyT = null;
  function notify(col) { dirty[col] = 1; if (notifyT) return; notifyT = setTimeout(flushNotify, 0); }
  function flushNotify() {
    notifyT = null; var cols = Object.keys(dirty); dirty = {};
    cols.forEach(function (col) {
      var c = C(col); if (!c.loaded) return;
      var map = view(col);
      c.subs.slice().forEach(function (s) {
        var j, snap;
        if (s.id === null) { snap = colSnap(map); j = JSON.stringify(snap.docs.map(function (d) { return [d.id, map[d.id]]; })); }
        else { snap = docSnap(s.id, map[s.id]); j = String(JSON.stringify(map[s.id])); }
        if (j === s.last) return; s.last = j;
        try { s.next(snap); } catch (e) { setTimeout(function () { throw e; }); }
      });
    });
  }
  function fail(col, e) {
    var c = C(col); c.err = e;
    c.subs.forEach(function (s) { if (s.error) try { s.error({code: isNet(e) ? 'unavailable' : errCode(e)}); } catch (x) {} });
  }

  function applyRow(col, id, data, v) {
    var c = C(col), cur = c.rows[id];
    if (cur && v != null && cur.v != null && cur.v >= v) return false;
    c.rows[id] = {data: data, v: v};
    return true;
  }
  function onChange(p) {
    var rec = p.eventType === 'DELETE' ? p.old : p.new;
    if (!rec || !rec.col || !S[rec.col]) { if (rec && rec.col) watchSelf(rec); return; }
    var c = S[rec.col];
    if (c.loading) { c.buf.push(p); return; }
    if (p.eventType === 'DELETE') delete c.rows[rec.id];
    else applyRow(rec.col, rec.id, rec.data, Number(rec.v));
    notify(rec.col); cacheSave(rec.col); watchSelf(rec);
  }

  function load(col) {
    var c = C(col);
    if (c.loading) return c.loading;
    c.buf = [];
    c.loading = (async function () {
      var rows = {}, from = 0, step = 1000;
      for (;;) {
        var r = await sb.from('docs').select('id,data,v').eq('col', col).order('id').range(from, from + step - 1);
        if (r.error) throw r.error;
        r.data.forEach(function (x) { rows[x.id] = {data: x.data, v: Number(x.v)}; });
        if (r.data.length < step) break;
        from += step;
      }
      return rows;
    })().then(function (rows) {
      /* se a leitura anterior tinha falhado, avisa as telas mesmo com dados iguais (para tirarem o aviso de "sem conexão") */
      if (c.err) c.subs.forEach(function (s) { s.last = null; });
      c.rows = rows; c.loaded = true; c.fresh = true; c.err = null; c.loading = null;
      var buf = c.buf; c.buf = [];
      buf.forEach(onChange);
      notify(col); cacheSave(col);
    }, function (e) {
      c.loading = null; c.buf = [];
      fail(col, e);
      setTimeout(function () { if (c.subs.length) load(col); }, isNet(e) ? 5000 : 30000);
    });
    return c.loading;
  }
  function reloadAll() { Object.keys(S).forEach(function (col) { if (S[col].subs.length || S[col].loaded) load(col); }); }

  function subscribe(col, id, next, error) {
    var c = C(col), s = {id: id, next: next, error: error, last: '__nada'};
    c.subs.push(s);
    if (c.loaded) notify(col);
    if (!c.fresh) load(col);
    return function () { var i = c.subs.indexOf(s); if (i >= 0) c.subs.splice(i, 1); };
  }

  /* ---------- fila de alterações ---------- */
  var flushing = false, retryT = null, seq = Date.now();
  function rpcFor(op) {
    if (op.op === 'set') return sb.rpc('doc_set', {p_col: op.col, p_id: op.id, p_data: op.data});
    if (op.op === 'merge') return sb.rpc('doc_merge', {p_col: op.col, p_id: op.id, p_patch: op.data});
    return sb.rpc('doc_del', {p_col: op.col, p_id: op.id});
  }
  async function flush() {
    if (flushing || !me) return;
    flushing = true;
    try {
      while (queue.length) {
        var op = queue[0], r;
        try { r = await rpcFor(op); } catch (e) { r = {error: e}; }
        if (r.error && isNet(r.error)) { retry(); break; }
        queue.shift(); saveQueue();
        var w = waiters[op.n];
        if (r.error) {
          // o banco recusou (permissão ou item que não existe mais): desfaz na tela
          console.warn('Alteração recusada pelo banco', op.col + '/' + op.id, r.error);
          if (w) w.reject({code: errCode(r.error), message: r.error.message});
          if (S[op.col]) load(op.col);
          notify(op.col);
          continue;
        }
        if (S[op.col]) {
          var c = S[op.col], nv = Number(r.data);
          if (op.op === 'del') delete c.rows[op.id];
          else if (!c.rows[op.id] || !(c.rows[op.id].v >= nv)) {
            var m = {}; if (c.rows[op.id]) m[op.id] = c.rows[op.id].data;
            applyOp(m, op.op === 'merge' && !m[op.id] ? {op: 'set', id: op.id, data: op.data} : op);
            c.rows[op.id] = {data: m[op.id], v: nv};
          }
          notify(op.col); cacheSave(op.col);
        }
        if (w) w.resolve();
      }
    } finally { flushing = false; }
  }
  function retry() { if (retryT) return; retryT = setTimeout(function () { retryT = null; flush(); }, 4000); }
  function write(op) {
    op.n = ++seq;
    if (op.data !== undefined) op.data = clone(op.data) || {};
    if (op.op === 'merge' && S[op.col] && S[op.col].loaded && view(op.col)[op.id] === undefined) return Promise.reject({code: 'not-found'});
    queue.push(op); saveQueue(); notify(op.col);
    return new Promise(function (resolve, reject) {
      var done = false, t = null;
      function fin(f, x) { if (done) return; done = true; clearTimeout(t); delete waiters[op.n]; f(x); }
      waiters[op.n] = {resolve: function () { fin(resolve); }, reject: function (e) { fin(reject, e); }};
      // sem internet (ou com a internet muito lenta) a alteração fica guardada no aparelho e a tela
      // segue normalmente; ela é enviada, na ordem, assim que o sinal voltar
      t = setTimeout(function () { fin(resolve); }, navigator.onLine ? 8000 : 0);
      flush();
    });
  }
  window.addEventListener('online', function () { flush(); reloadAll(); });
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible' && me) { flush(); reloadAll(); checkNivel(); } });

  /* ---------- interface usada pelo app ---------- */
  function docRef(path) {
    var p = split(path);
    return {
      id: p.id, path: path,
      get: async function () {
        var c = C(p.col);
        if (!c.loaded) {
          var r = await sb.from('docs').select('data,v').eq('col', p.col).eq('id', p.id).maybeSingle();
          if (r.error && !isNet(r.error)) throw {code: errCode(r.error)};
          if (!r.error && !c.loaded) { var m = {}; if (r.data) m[p.id] = r.data.data; queue.forEach(function (op) { if (op.col === p.col && op.id === p.id) applyOp(m, op); }); return docSnap(p.id, m[p.id]); }
        }
        return docSnap(p.id, view(p.col)[p.id]);
      },
      set: function (d) { return write({op: 'set', col: p.col, id: p.id, data: d}); },
      update: function (d) { return write({op: 'merge', col: p.col, id: p.id, data: d}); },
      delete: function () { return write({op: 'del', col: p.col, id: p.id}); },
      onSnapshot: function (next, error) { return subscribe(p.col, p.id, next, error); },
      collection: function (n) { return colRef(path + '_' + n); }
    };
  }
  function colRef(col) {
    return {
      path: col,
      doc: function (id) { return docRef(col + '/' + (id || randId())); },
      onSnapshot: function (next, error) { return subscribe(col, null, next, error); },
      get: async function () { var c = C(col); if (!c.loaded) await load(col); return colSnap(view(col)); }
    };
  }
  var db = {doc: docRef, collection: colRef};

  var userCap = {
    id: async function () { return me ? me.id : null; },
    isOwner: async function () { return nivel >= 3; },
    canEdit: async function () { return nivel >= 2; },
    email: function () { return me ? me.email : ''; }
  };

  var assets = {
    upload: async function (blob, opt) {
      var ext = /png/.test(opt && opt.type || '') ? 'png' : 'jpg';
      var id = Date.now().toString(36) + '-' + randId().slice(0, 8) + '.' + ext;
      var r = await sb.storage.from('fotos').upload(id, blob, {contentType: (opt && opt.type) || 'image/jpeg', upsert: false});
      if (r.error) throw r.error;
      return {id: id};
    },
    delete: async function (id) { var r = await sb.storage.from('fotos').remove([id]); if (r.error) throw r.error; }
  };
  window.__fotoUrl = function (id) { return CFG.url + '/storage/v1/object/public/fotos/' + encodeURIComponent(id); };

  /* fotos das notas de entrada: arquivo privado, só o master; o link para ver vale 1 hora */
  window.__notasFotos = {
    upload: async function (blob) {
      var pdf = blob && blob.type === 'application/pdf';
      var id = new Date().toISOString().slice(0, 7) + '/' + Date.now().toString(36) + '-' + randId().slice(0, 8) + (pdf ? '.pdf' : '.jpg');
      var r = await sb.storage.from('notas').upload(id, blob, {contentType: pdf ? 'application/pdf' : 'image/jpeg', upsert: false});
      if (r.error) throw r.error;
      return id;
    },
    url: async function (id) {
      var r = await sb.storage.from('notas').createSignedUrl(id, 3600);
      if (r.error) throw r.error;
      return r.data.signedUrl;
    },
    remove: async function (ids) { if (!ids || !ids.length) return; var r = await sb.storage.from('notas').remove(ids); if (r.error) throw r.error; },
    /* leitura automática da foto (função ler-nota no Supabase, com o Claude) */
    ler: async function (ids, nomes) {
      var r = await sb.functions.invoke('ler-nota', {body: {fotos: ids, estoque: nomes || []}});
      if (r.error) { var e = new Error('ler-nota'); e.code = (r.error.context && r.error.context.status === 403) ? 'sem_permissao' : 'servico'; throw e; }
      return r.data;
    }
  };

  var downloads = {
    save: async function (o) {
      var blob = new Blob([o.data], {type: /\.html?$/i.test(o.filename) ? 'text/html' : 'application/octet-stream'});
      var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = o.filename || 'arquivo';
      document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
      return {status: 'saved'};
    }
  };

  var caps = {db: db, user: userCap, assets: assets, downloads: downloads, desktop: null};
  var readyResolve, ready = new Promise(function (r) { readyResolve = r; });
  window.claude = {use: function (n) { return ready.then(function () { return caps[n] || null; }); }};

  /* ---------- nível de acesso ---------- */
  async function fetchNivel() {
    var r = await sb.rpc('meu_nivel');
    if (r.error) throw r.error;
    return Number(r.data) || 0;
  }
  var nivelT = null;
  async function checkNivel() {
    if (!me) return;
    try {
      var n = await fetchNivel();
      try { localStorage.setItem(NKEY, me.id + ':' + n); } catch (e) {}
      if (n !== nivel) location.reload();
    } catch (e) {}
  }
  function watchSelf(rec) {
    if (!me || !rec) return;
    if ((rec.col === 'garcons' || rec.col === 'pedidos_acesso') && rec.id === me.id) setTimeout(checkNivel, 800);
  }

  var channel = null, chanUp = false;
  function startRealtime() {
    if (channel) return;
    channel = sb.channel('docs-' + randId().slice(0, 6))
      .on('postgres_changes', {event: '*', schema: 'public', table: 'docs'}, onChange)
      .subscribe(function (st) {
        if (st === 'SUBSCRIBED') { chanUp = true; reloadAll(); flush(); }
        else if (st === 'CHANNEL_ERROR' || st === 'TIMED_OUT' || st === 'CLOSED') {
          chanUp = false;
          if (st !== 'CLOSED') Object.keys(S).forEach(function (col) { fail(col, {message: 'network'}); });
        }
      });
  }

  async function start(session) {
    if (started) return;
    started = true;
    me = session.user;
    var cached = null;
    try { var s = localStorage.getItem(NKEY) || ''; if (s.indexOf(me.id + ':') === 0) cached = Number(s.split(':')[1]); } catch (e) {}
    try { nivel = await fetchNivel(); try { localStorage.setItem(NKEY, me.id + ':' + nivel); } catch (e) {} }
    catch (e) { nivel = cached != null ? cached : 0; }
    // dados guardados no aparelho: a tela abre na hora, e o banco atualiza em seguida
    try {
      var dados = await cacheLoad(me.id);
      Object.keys(dados).forEach(function (col) { var c = C(col); if (!c.loaded) { c.rows = dados[col] || {}; c.loaded = true; } });
    } catch (e) {}
    hideLogin();
    startRealtime();
    flush();
    if (nivel < 1) nivelT = setInterval(checkNivel, 20000);
    readyResolve();
  }

  window.__sair = async function () {
    if (queue.length && !confirmSair()) return;
    try { await sb.auth.signOut(); } catch (e) {}
    try { localStorage.removeItem(QKEY); localStorage.removeItem(NKEY); localStorage.removeItem('dida_view'); } catch (e) {}
    cacheClear();
    location.reload();
  };
  var sairArmed = 0;
  function confirmSair() { if (Date.now() - sairArmed < 4000) return true; sairArmed = Date.now(); alertBox('Há alterações que ainda não foram enviadas. Toque em Sair de novo para sair mesmo assim.'); return false; }
  function alertBox(t) { var el = document.getElementById('toast'); if (el) { el.textContent = t; el.hidden = false; el.classList.add('show'); setTimeout(function () { el.classList.remove('show'); }, 4000); } }
  window.__pendentes = function () { return queue.length; };

  /* ---------- tela de entrada ---------- */
  var box = null, mode = 'entrar', recovery = false;
  function msg(e) {
    var m = String((e && e.message) || e || '');
    if (/invalid login credentials/i.test(m)) return 'E-mail ou senha incorretos.';
    if (/already registered|already exists/i.test(m)) return 'Este e-mail já tem conta. Toque em "Já tenho conta" e entre.';
    if (/password should be at least|weak/i.test(m)) return 'A senha precisa ter pelo menos 6 caracteres.';
    if (/email not confirmed/i.test(m)) return 'Este e-mail ainda não foi confirmado. Abra o e-mail de confirmação que o sistema enviou.';
    if (/rate limit|too many/i.test(m)) return 'Muitas tentativas seguidas. Espere alguns minutos e tente de novo.';
    if (/invalid.*email|email.*invalid/i.test(m)) return 'Confira o e-mail digitado.';
    if (isNet(e)) return 'Sem internet. Confira a conexão e tente de novo.';
    return 'Não deu certo: ' + m;
  }
  function el(html) { var d = document.createElement('div'); d.innerHTML = html; return d.firstChild; }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]; }); }
  function showLogin(note) {
    if (!box) {
      box = el('<div id="loginBox" class="gate" style="position:fixed;inset:0;z-index:50;overflow:auto;background:var(--bg,#111);max-width:none"></div>');
      document.body.appendChild(box);
    }
    var logo = LOGO();
    var t = recovery ? {h: 'Crie uma senha nova', b: 'Salvar senha nova'} : mode === 'criar' ? {h: 'Criar conta', b: 'Criar conta'} : mode === 'esqueci' ? {h: 'Esqueci a senha', b: 'Enviar e-mail'} : {h: 'Entrar', b: 'Entrar'};
    box.innerHTML = '<div style="max-width:480px;margin:0 auto;width:100%;display:flex;flex-direction:column;gap:14px">' +
      (logo ? '<div class="mark logo"><img src="' + logo + '" alt=""></div>' : '') +
      '<p class="hint" style="margin:0">Sistema Boteco do Dida</p><h2>' + t.h + '</h2>' +
      (mode === 'criar' && !recovery ? '<p class="hint">Use o seu e-mail e escolha uma senha. Depois de criar, peça ao caixa para liberar o seu acesso.</p>' : '') +
      (mode === 'esqueci' && !recovery ? '<p class="hint">Vamos mandar um link para o seu e-mail. Abra o link neste aparelho para criar uma senha nova.</p>' : '') +
      '<form class="form" id="loginForm" novalidate>' +
      (recovery ? '' : '<label class="wide" for="lg-mail">E-mail<input id="lg-mail" name="mail" type="email" autocomplete="username" inputmode="email" autocapitalize="off" required></label>') +
      (mode === 'esqueci' && !recovery ? '' : '<label class="wide" for="lg-pass">' + (recovery ? 'Senha nova' : 'Senha') + '<input id="lg-pass" name="pass" type="password" minlength="6" autocomplete="' + (mode === 'entrar' && !recovery ? 'current-password' : 'new-password') + '" required></label>') +
      '<div class="actions"><button class="btn primary" type="submit" style="width:100%">' + t.b + '</button></div></form>' +
      '<p id="lg-msg" role="status" class="hint" style="min-height:1.4em">' + esc(note || '') + '</p>' +
      (recovery ? '' : '<div style="display:flex;flex-direction:column;gap:8px">' +
        (mode !== 'entrar' ? '<button class="btn" type="button" data-lg="entrar">Já tenho conta</button>' : '<button class="btn" type="button" data-lg="criar">Criar conta</button><button class="btn" type="button" data-lg="esqueci">Esqueci a senha</button>') +
      '</div>') + '</div>';
    box.hidden = false;
  }
  function hideLogin() { if (box) { box.remove(); box = null; } }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-lg]'); if (!b) return;
    mode = b.getAttribute('data-lg'); showLogin('');
  });
  document.addEventListener('submit', function (e) {
    if (!e.target || e.target.id !== 'loginForm') return;
    e.preventDefault(); e.stopImmediatePropagation();
    var f = e.target, mail = f.elements.mail ? f.elements.mail.value.trim().toLowerCase() : '', pass = f.elements.pass ? f.elements.pass.value : '';
    var out = document.getElementById('lg-msg'), btn = f.querySelector('button[type=submit]');
    function say(t) { out.textContent = t; }
    if (!recovery && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)) { say('Confira o e-mail digitado.'); return; }
    if ((mode !== 'esqueci' || recovery) && pass.length < 6) { say('A senha precisa ter pelo menos 6 caracteres.'); return; }
    btn.disabled = true; say('Aguarde…');
    (async function () {
      try {
        if (recovery) {
          var u = await sb.auth.updateUser({password: pass}); if (u.error) throw u.error;
          recovery = false; var s0 = await sb.auth.getSession(); if (s0.data.session) start(s0.data.session);
        } else if (mode === 'esqueci') {
          var r = await sb.auth.resetPasswordForEmail(mail, {redirectTo: location.origin + location.pathname});
          if (r.error) throw r.error;
          say('Pronto. Se este e-mail tiver conta, o link chega em alguns minutos (confira também o spam).'); btn.disabled = false;
        } else if (mode === 'criar') {
          var c = await sb.auth.signUp({email: mail, password: pass, options: {emailRedirectTo: location.origin + location.pathname}});
          if (c.error) throw c.error;
          if (c.data.session) start(c.data.session);
          else { mode = 'entrar'; showLogin('Conta criada. Confirme pelo link enviado ao seu e-mail e depois entre aqui.'); }
        } else {
          var l = await sb.auth.signInWithPassword({email: mail, password: pass});
          if (l.error) throw l.error;
          start(l.data.session);
        }
      } catch (err) { say(msg(err)); btn.disabled = false; }
    })();
  }, true);

  /* ---------- início ---------- */
  function boot() {
    if (!sb) {
      // sem a biblioteca (sem internet na primeira abertura) não há como entrar
      readyResolve(); caps.db = null;
      return;
    }
    sb.auth.onAuthStateChange(function (ev, session) {
      if (ev === 'PASSWORD_RECOVERY') { recovery = true; showLogin(''); return; }
      if (ev === 'SIGNED_OUT' && started) location.reload();
    });
    function stored() { try { var x = JSON.parse(localStorage.getItem('dida-sessao') || 'null'); return x && x.user ? x : null; } catch (e) { return null; } }
    sb.auth.getSession().then(function (r) {
      var s = r && r.data && r.data.session;
      // sem internet a sessão vencida não renova agora: abre com a sessão guardada e renova depois
      if (!s && r && r.error && isNet(r.error)) s = stored();
      if (s && !recovery) start(s); else showLogin('');
    }, function () { var s = stored(); if (s) start(s); else showLogin(''); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
