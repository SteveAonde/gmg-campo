'use strict';
/* GMG Campo – coleta offline de Grupos Motor Gerador
 * Dados ficam no aparelho (IndexedDB) e são enviados ao Google Sheets/Drive
 * (via Apps Script) quando houver internet. */

const CFG = window.APP_CONFIG;
const VERSAO = '1.18.1';
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10));
const agoraISO = () => new Date().toISOString();
const fmtData = (iso) => iso ? new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—';
const CAT_LABEL = Object.fromEntries(CFG.FOTOS.map((f) => [f.k, f.l]));
const CAMPOS = CFG.SECOES.flatMap((s) => s.campos.map((c) => ({ ...c, secao: s.titulo })));
const norm = (v) => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const SEM_INFO = /N[AÃ]O (INFORMADO|FOTOGRAFADO)|LEVANTAR|^-+$/i;
const listaCompleta = () => S.estacoes.length > 0 && S.estacoes.every((e) => 'tec' in e && 'gmgs' in e);
const dataBR = (s) => { const m = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(s || ''); return m ? `${m[3]}-${m[2]}-${m[1]}` : (s || '9999'); };

// Dado da base (aba GMG_BASE) para a estação/GMG da vistoria
function baseGmg(v) {
  const e = v && S.estMap.get(v.estacao);
  if (!e || !e.gmgs || !e.gmgs.length) return null;
  return e.gmgs.find((g) => Number(g.n) === Number(v.gmgNum)) || null;
}
const limpaBase = (x) => { x = String(x ?? '').trim(); return x && !SEM_INFO.test(x) ? x : ''; };
const SIT = { ok: 'Confirmado', corr: 'Corrigido', lev: 'Levantado em campo', ni: 'Não identificado' };
function itemBase(it, v) { const b = baseGmg(v); return b ? limpaBase(b[it.base]) : ''; }
function situacao(it, v) {
  const st = v.conf?.[it.k];
  if (st === 'corr' && norm(v.dados[it.k]) === norm(itemBase(it, v))) return 'ok';
  return st;
}
function correcoes(v) {
  return CFG.CONFERIR.filter((it) => situacao(it, v) === 'corr')
    .map((it) => `${it.l}: "${itemBase(it, v)}" → "${v.dados[it.k] ?? ''}"`);
}

// ------------------------------------------------------------------ Vistoria registrada na planilha
const SIT_INV = Object.fromEntries(Object.entries(SIT).map(([k, v]) => [v, k]));
const catDeRotulo = (l) => CFG.FOTOS.find((c) => c.l === l || c.lSem === l || (c.alias || []).includes(l))?.k || 'outras';
function isoDeBR(s) {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/.exec(String(s || '').trim());
  if (!m) return s ? String(s) : agoraISO();
  return new Date(+m[3], +m[2] - 1, +m[1], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)).toISOString();
}
const numBR = (x) => { const n = Number(String(x ?? '').replace(/\./g, (c, i, t) => (t.includes(',') ? '' : c)).replace(',', '.')); return isNaN(n) || x === '' ? null : n; };

// Monta a vistoria do app a partir da linha da planilha (mesmo ID → reenviar atualiza a mesma linha)
function vistoriaDoServidor(r) {
  const L = r.linha;
  const dados = {}, conf = {};
  for (const it of CFG.CONFERIR) {
    const sit = SIT_INV[L[`${it.l} – situação`]];
    if (sit) { conf[it.k] = sit; dados[it.k] = L[`${it.l} – campo`] ?? ''; }
  }
  for (const sec of CFG.SECOES) for (const c of sec.campos) { const x = L[`${sec.titulo} – ${c.l}`]; if (x != null) dados[c.k] = x; }
  const lat = numBR(L['Latitude']), lon = numBR(L['Longitude']);
  const est = String(L['Estação']).toUpperCase(), n = Number(L['GMG nº']) || 1;
  return {
    id: r.id, status: 'enviada', origem: 'planilha', estacao: est, gmgNum: n,
    criadoEm: isoDeBR(L['Criado em']), finalizadoEm: isoDeBR(L['Finalizado em']), atualizadoEm: isoDeBR(L['Finalizado em']),
    enviadaEm: isoDeBR(L['Recebido em']), gps: lat != null && lon != null ? { lat, lon, acc: numBR(L['Precisão GPS (m)']) || 0, manual: L['Origem das coordenadas'] === 'Informada manualmente' } : null,
    dados, conf, edit: {}, confChave: est + '#' + n, enviadoDados: true, pastaUrl: L['Pasta de fotos'] || '',
    tecnicoRegistro: L['Técnico nome'] || '',
    fotosServidor: (r.fotos || []).map((f) => ({ ...f, k: catDeRotulo(f.categoria) })),
  };
}

function quemQuando(e, n, lv = []) {
  const f = (e?.feitos || []).find((x) => Number(x.n) === Number(n));
  if (f) return `por ${f.tec || 'técnico não informado'}${f.em ? ' em ' + String(f.em).slice(0, 16) : ''}`;
  const l = lv.filter((v) => v.status === 'enviada' && Number(v.gmgNum) === Number(n))[0];
  return l ? `neste aparelho em ${fmtData(l.finalizadoEm)}` : '';
}

// Abre a vistoria já registrada de uma estação concluída (só visualização, com opção de reabrir)
async function abrirConcluida(est, n) {
  const local = (await DB.all('vistorias')).filter((v) => v.estacao === est && Number(v.gmgNum) === n && v.status === 'enviada')
    .sort((a, b) => (b.finalizadoEm || '').localeCompare(a.finalizadoEm || ''))[0];
  if (navigator.onLine) {
    try {
      toast('Carregando a vistoria registrada…', 2000);
      const j = await api('buscar', { estacao: est, gmgNum: n });
      if (j.vistoria) {
        const v = vistoriaDoServidor(j.vistoria);
        const ant = await DB.get('vistorias', v.id);
        if (ant && ant.status !== 'enviada') return abrirVistoria(ant.id);      // já reaberta neste aparelho
        await DB.put('vistorias', v);
        return abrirVistoria(v.id, { podeReabrir: true });
      }
    } catch (e) { if (!local) return toast('Não foi possível carregar a vistoria: ' + e.message, 5000); }
  }
  if (local) return abrirVistoria(local.id, { podeReabrir: true });
  toast('Sem internet: a vistoria registrada desta estação não está neste aparelho. Tente novamente com internet.', 6000);
}

// ------------------------------------------------------------------ IndexedDB
const DB = (() => {
  let dbp;
  const open = () => dbp || (dbp = new Promise((res, rej) => {
    const r = indexedDB.open('gmg-campo', 1);
    r.onupgradeneeded = () => {
      const d = r.result;
      d.createObjectStore('vistorias', { keyPath: 'id' });
      d.createObjectStore('fotos', { keyPath: 'id' }).createIndex('vistoriaId', 'vistoriaId');
      d.createObjectStore('meta');
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  }));
  const run = (store, mode, fn) => open().then((d) => new Promise((res, rej) => {
    const t = d.transaction(store, mode);
    const r = fn(t.objectStore(store));
    t.oncomplete = () => res(r ? r.result : undefined);
    t.onerror = () => rej(t.error);
    t.onabort = () => rej(t.error || new Error('Transação cancelada'));
  }));
  return {
    get: (st, k) => run(st, 'readonly', (s) => s.get(k)),
    put: (st, v, k) => run(st, 'readwrite', (s) => (k === undefined ? s.put(v) : s.put(v, k))),
    del: (st, k) => run(st, 'readwrite', (s) => s.delete(k)),
    all: (st) => run(st, 'readonly', (s) => s.getAll()),
    byIndex: (st, idx, v) => run(st, 'readonly', (s) => s.index(idx).getAll(v)),
  };
})();

// ------------------------------------------------------------------ Estado
const S = {
  user: null,          // {matricula, pin, nome}
  estacoes: [],        // [{id, uf, loc, nome, end, lat, lon}]
  estMap: new Map(),
  estAtualizadoEm: null,
  ultimaSync: null,
  view: 'home',
  v: null,             // vistoria aberta
  syncing: false,
  syncMsg: '',
};

// ------------------------------------------------------------------ UI utils
function toast(msg, ms = 3500) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove('show'), ms);
}
function atualizarRede() {
  const n = $('#net');
  if (S.syncing) { n.textContent = '⟳ Enviando'; n.className = 'net sync'; return; }
  n.textContent = navigator.onLine ? '● Online' : '● Offline';
  n.className = 'net ' + (navigator.onLine ? 'on' : 'off');
}
// Raiz para sobreposições (permite embutir o app numa página de demonstração)
const raizUI = () => document.querySelector('[data-gmg-root]') || document.body;
function dialogo(msg, { ok = 'OK', cancelar = null, perigo = false } = {}) {
  return new Promise((res) => {
    const m = document.createElement('div');
    m.className = 'modal';
    m.innerHTML = `<div class="modal-box" role="dialog" aria-modal="true"><p class="modal-msg">${esc(msg)}</p>
      <div class="row gap modal-acoes">${cancelar ? `<button class="btn ghost" data-r="0">${esc(cancelar)}</button>` : ''}
      <button class="btn ${perigo ? 'danger' : 'primary'}" data-r="1">${esc(ok)}</button></div></div>`;
    m.addEventListener('click', (e) => {
      const b = e.target.closest('[data-r]');
      if (!b && e.target !== m) return;
      e.stopPropagation(); m.remove(); res(b ? b.dataset.r === '1' : false);
    });
    raizUI().appendChild(m);
    m.querySelector('[data-r="1"]').focus();
  });
}
function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }
function distKm(a, b) {
  const R = 6371, r = (x) => x * Math.PI / 180;
  const dLat = r(b.lat - a.lat), dLon = r(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

// ------------------------------------------------------------------ API (Apps Script)
async function api(action, payload = {}, timeoutMs = 60000) {
  if (!CFG.API_URL || CFG.API_URL.startsWith('COLE_')) throw new Error('URL da API não configurada (config.js).');
  const u = S.user || {};
  const ctrl = new AbortController();
  const to = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(CFG.API_URL, {
      method: 'POST',
      // text/plain evita "preflight" CORS, que o Apps Script não suporta
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ matricula: u.matricula, pin: u.pin, versao: VERSAO, ...payload, action }),
      signal: ctrl.signal,
      redirect: 'follow',
    });
    if (!r.ok) throw new Error('Servidor respondeu HTTP ' + r.status);
    let j;
    try { j = await r.json(); } catch { throw new Error('Resposta inválida do servidor (verifique a implantação do Apps Script).'); }
    if (!j.ok) {
      const e = new Error(j.erro || 'Erro no servidor'); e.auth = j.auth === false;
      if (e.auth && action !== 'login' && S.user) setTimeout(sessaoInvalida, 0);
      throw e;
    }
    return j;
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('Tempo esgotado – conexão lenta ou instável.');
    if (e instanceof TypeError) throw new Error('Sem conexão com o servidor.');
    throw e;
  } finally { clearTimeout(to); }
}

async function baixarEstacoes(silencioso) {
  try {
    const j = await api('estacoes');
    S.estacoes = j.estacoes || [];
    S.estAtualizadoEm = agoraISO();
    await DB.put('meta', { lista: S.estacoes, em: S.estAtualizadoEm }, 'estacoes');
    indexarEstacoes();
    const removidas = await limparEnviadasRemovidas();
    if (!silencioso) toast(`${S.estacoes.length} estações atualizadas.${removidas ? ` ${removidas} vistoria(s) apagada(s) da planilha foram removidas do aparelho.` : ''}`);
  } catch (e) {
    if (!silencioso) toast('Não foi possível atualizar estações: ' + e.message, 5000);
  }
}
// A planilha é a referência: vistorias enviadas que não existem mais nela saem do aparelho.
// Rascunhos e vistorias ainda não enviadas nunca são apagados.
async function limparEnviadasRemovidas() {
  let n = 0;
  try {
    const vs = await DB.all('vistorias');
    for (const v of vs) {
      if (v.status !== 'enviada') continue;
      const e = S.estMap.get(String(v.estacao).toUpperCase());
      if (!e || !Array.isArray(e.feitos)) continue;                 // sem informação do servidor: não mexe
      if (e.feitos.some((f) => Number(f.n) === Number(v.gmgNum))) continue;
      for (const f of await DB.byIndex('fotos', 'vistoriaId', v.id)) await DB.del('fotos', f.id);
      await DB.del('vistorias', v.id);
      n++;
    }
  } catch (e) { console.warn('limpeza', e); }
  return n;
}
function indexarEstacoes() { S.estMap = new Map(S.estacoes.map((e) => [String(e.id).toUpperCase(), e])); }

// ------------------------------------------------------------------ GPS
const GPS = {
  last: null, erro: null, watchId: null, listeners: new Set(),
  start() {
    if (!('geolocation' in navigator) || this.watchId != null) return;
    this.watchId = navigator.geolocation.watchPosition(
      (p) => {
        this.last = { lat: +p.coords.latitude.toFixed(7), lon: +p.coords.longitude.toFixed(7), acc: Math.round(p.coords.accuracy), alt: p.coords.altitude != null ? Math.round(p.coords.altitude) : null, ts: Date.now() };
        this.erro = null;
        this.listeners.forEach((f) => f());
      },
      (err) => {
        this.erro = err.code === 1 ? 'Permissão de localização negada. Libere nas configurações do navegador.' : 'GPS sem sinal (' + err.message + ')';
        this.listeners.forEach((f) => f());
      },
      { enableHighAccuracy: true, maximumAge: 15000, timeout: 60000 }
    );
  },
  stop() { if (this.watchId != null) navigator.geolocation.clearWatch(this.watchId); this.watchId = null; },
  fresh(maxMs = 120000) { return this.last && Date.now() - this.last.ts < maxMs ? this.last : null; },
};

// ------------------------------------------------------------------ Coordenadas digitadas
function lerCoordenadas(latTxt, lonTxt) {
  let a = String(latTxt || '').trim().replace(/[\u2212\u2013\u2014]/g, '-'), b = String(lonTxt || '').trim().replace(/[\u2212\u2013\u2014]/g, '-');
  // "-21.7878, -46.5613" colado num campo só (formato do Google Maps)
  const par = /^(-?\d+(?:[.,]\d+)?)\s*[,;\s]\s*(-?\d+(?:[.,]\d+)?)$/.exec(a.replace(/\s+/g, ' '));
  if (par && !b) { a = par[1]; b = par[2]; }
  else if (/^-?\d+\.\d+,\s*-?\d+\.\d+$/.test(a)) { [a, b] = a.split(/,\s*/); }
  const n = (x) => Number(String(x).replace(',', '.'));
  const lat = n(a), lon = n(b);
  if (!a || !b || isNaN(lat) || isNaN(lon)) return { erro: 'Informe latitude e longitude em graus decimais, ex.: -21.7878 e -46.5613.' };
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return { erro: 'Coordenadas fora do intervalo válido.' };
  let aviso = '';
  if (lat < -34 || lat > 6 || lon < -75 || lon > -28) aviso = 'Essas coordenadas ficam fora do Brasil. Confira se a latitude e a longitude não estão trocadas ou sem o sinal de menos.';
  return { lat: +lat.toFixed(7), lon: +lon.toFixed(7), aviso };
}

// Localização e data gravadas pela câmera na foto (EXIF), quando existirem
async function lerExif(file) {
  try {
    const buf = new DataView(await file.slice(0, 256 * 1024).arrayBuffer());
    if (buf.getUint16(0) !== 0xFFD8) return {};
    let o = 2;
    while (o + 4 < buf.byteLength) {
      const marca = buf.getUint16(o), tam = buf.getUint16(o + 2);
      if (marca === 0xFFE1 && buf.getUint32(o + 4) === 0x45786966) return lerTiff(buf, o + 10);
      if ((marca & 0xFF00) !== 0xFF00) break;
      o += 2 + tam;
    }
  } catch (e) { /* sem EXIF */ }
  return {};
}
function lerTiff(d, t) {
  const le = d.getUint16(t) === 0x4949;
  const u16 = (p) => d.getUint16(p, le), u32 = (p) => d.getUint32(p, le);
  const ifd = (p) => { const n = u16(t + p), tags = {}; for (let i = 0; i < n; i++) { const e = t + p + 2 + i * 12; tags[u16(e)] = { tipo: u16(e + 2), qtd: u32(e + 4), val: e + 8 }; } return tags; };
  const ascii = (tg) => { const off = tg.qtd > 4 ? t + u32(tg.val) : tg.val; let s = ''; for (let i = 0; i < tg.qtd - 1; i++) s += String.fromCharCode(d.getUint8(off + i)); return s; };
  const rac3 = (tg) => { const off = t + u32(tg.val); const r = (i) => u32(off + i * 8) / (u32(off + i * 8 + 4) || 1); return r(0) + r(1) / 60 + r(2) / 3600; };
  const out = {};
  const i0 = ifd(u32(t + 4));
  if (i0[0x8769]) {
    const ex = ifd(u32(i0[0x8769].val));
    const dt = ex[0x9003] && ascii(ex[0x9003]);
    const m = dt && /^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})/.exec(dt);
    if (m) out.data = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]).toISOString();
  }
  if (i0[0x8825]) {
    const g = ifd(u32(i0[0x8825].val));
    if (g[2] && g[4]) {
      let lat = rac3(g[2]), lon = rac3(g[4]);
      if (g[1] && ascii(g[1]) === 'S') lat = -lat;
      if (g[3] && ascii(g[3]) === 'W') lon = -lon;
      if (lat || lon) out.pos = { lat: +lat.toFixed(7), lon: +lon.toFixed(7), acc: null, origem: 'foto' };
    }
  }
  return out;
}

// ------------------------------------------------------------------ Fotos
function carregarImagem(file) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => res({ img, url });
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('Não foi possível ler a imagem.')); };
    img.src = url;
  });
}

async function processarFoto(file, ctx) {
  const { img, url } = await carregarImagem(file);
  let w = img.naturalWidth, h = img.naturalHeight;
  const esc_ = Math.min(1, CFG.FOTO_MAX_PX / Math.max(w, h));
  w = Math.round(w * esc_); h = Math.round(h * esc_);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.drawImage(img, 0, 0, w, h);
  URL.revokeObjectURL(url);

  // Carimbo com estação, categoria, coordenadas, data e técnico
  const p = ctx.pos;
  const linhas = [
    `${ctx.estacao}  ·  GMG ${ctx.gmgNum}  ·  ${ctx.categoria}`,
    p ? `Lat ${p.lat.toFixed(6)}  Lon ${p.lon.toFixed(6)}  ${p.origem === 'manual' ? '(informada manualmente)' : p.origem === 'foto' ? '(GPS da foto)' : `(±${p.acc} m)`}` : 'GPS indisponível no momento da foto',
    `${new Date(ctx.data).toLocaleString('pt-BR')}  ·  ${ctx.tecnico}`,
  ];
  const fs = Math.max(14, Math.round(Math.min(w, h) / 34));
  const lh = Math.round(fs * 1.3), pad = Math.round(fs * 0.6);
  const bh = linhas.length * lh + pad * 2;
  g.fillStyle = 'rgba(0,0,0,0.62)';
  g.fillRect(0, h - bh, w, bh);
  g.fillStyle = '#fff';
  g.font = `600 ${fs}px system-ui, -apple-system, Roboto, sans-serif`;
  g.textBaseline = 'top';
  linhas.forEach((t, i) => g.fillText(t, pad, h - bh + pad + i * lh, w - pad * 2));

  const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', CFG.FOTO_QUALIDADE));
  if (!blob) throw new Error('Falha ao gerar a imagem.');
  const tc = document.createElement('canvas');
  const ts = 260 / Math.max(w, h);
  tc.width = Math.round(w * ts); tc.height = Math.round(h * ts);
  tc.getContext('2d').drawImage(c, 0, 0, tc.width, tc.height);
  return { blob, thumb: tc.toDataURL('image/jpeg', 0.7), w, h };
}

function blobParaBase64(blob) {
  return new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => res(String(fr.result).split(',')[1]);
    fr.onerror = () => rej(fr.error);
    fr.readAsDataURL(blob);
  });
}

// ------------------------------------------------------------------ Sincronização
function montarPayloadVistoria(v) {
  const campos = [];
  for (const sec of CFG.SECOES) {
    for (const c of sec.campos) {
      let val = v.dados[c.k] ?? '';
      if (c.t === 'number' && val !== '') { const n = Number(String(val).replace(',', '.')); val = isNaN(n) ? val : n; }
      campos.push({ k: c.k, l: `${sec.titulo} – ${c.l}`, v: val });
    }
  }
  const conf = [];
  for (const it of CFG.CONFERIR) {
    const st = situacao(it, v);
    let val = st === 'ni' ? '' : (v.dados[it.k] ?? '');
    if (it.t === 'number' && val !== '') { const n = Number(String(val).replace(',', '.')); if (!isNaN(n)) val = n; }
    conf.push({ k: it.k + '_base', l: `${it.l} – planilha`, v: itemBase(it, v) });
    conf.push({ k: it.k, l: `${it.l} – campo`, v: val });
    conf.push({ k: it.k + '_sit', l: `${it.l} – situação`, v: SIT[st] || '' });
  }
  const corr = correcoes(v);
  conf.push({ k: 'conf_corr', l: 'Correções', v: semAcesso(v) ? 'Não se aplica (local sem acesso)' : gmgAusente(v) ? 'Não se aplica (GMG ausente)' : corr.length ? corr.join(' | ') : 'Nenhuma' });
  campos.unshift(...conf);
  campos.push({ k: 'gps_origem', l: 'Origem das coordenadas', v: v.gps ? (v.gps.manual ? 'Informada manualmente' : 'GPS do aparelho') : '' });
  return {
    id: v.id, estacao: v.estacao, gmgNum: v.gmgNum,
    criadoEm: v.criadoEm, finalizadoEm: v.finalizadoEm,
    gps: v.gps, campos, versao: VERSAO,
  };
}

async function sincronizar(manual) {
  if (S.syncing) return;
  if (!S.user) return;
  if (!navigator.onLine) { if (manual) toast('Sem internet. Os dados continuam salvos no aparelho.'); return; }
  S.syncing = true; atualizarRede();
  let okV = 0, okF = 0, falhas = 0, ultimoErro = '';
  try {
    const vs = (await DB.all('vistorias')).filter((v) => v.status === 'pendente').sort((a, b) => a.finalizadoEm.localeCompare(b.finalizadoEm));
    for (const v of vs) {
      try {
        if (!v.enviadoDados) {
          setSyncMsg(`Enviando dados ${v.estacao}…`);
          const r = await api('vistoria', { vistoria: montarPayloadVistoria(v) });
          v.enviadoDados = true; v.pastaUrl = r.pasta || v.pastaUrl;
          await DB.put('vistorias', v);
        }
        const fotos = (await DB.byIndex('fotos', 'vistoriaId', v.id)).filter((f) => !f.enviada);
        let i = 0;
        for (const f of fotos) {
          i++;
          setSyncMsg(`${v.estacao}: foto ${i}/${fotos.length}…`);
          const b64 = await blobParaBase64(fotoBlob(f));
          const r = await api('foto', {
            foto: {
              id: f.id, vistoriaId: v.id, estacao: v.estacao, gmgNum: v.gmgNum,
              categoria: rotuloCat(f.categoria, v), grupo: grupoPasta(f.categoria), capturadaEm: f.capturadaEm,
              pos: f.pos, base64: b64,
            },
          }, 180000);
          f.enviada = true; f.url = r.url; f.blob = null; f.dados = null; f.dataUrl = null; f.enviadaEm = agoraISO();
          await DB.put('fotos', f);
          okF++;
        }
        v.status = 'enviada'; v.enviadaEm = agoraISO(); v.erroEnvio = null;
        await DB.put('vistorias', v);
        okV++;
      } catch (e) {
        falhas++; ultimoErro = e.message;
        v.erroEnvio = e.message;
        await DB.put('vistorias', v);
        if (e.auth || !navigator.onLine || /conex|Tempo esgotado/.test(e.message)) break;
      }
    }
    S.ultimaSync = agoraISO();
    await DB.put('meta', S.ultimaSync, 'ultimaSync');
    if (navigator.onLine && (!S.estAtualizadoEm || Date.now() - new Date(S.estAtualizadoEm) > 3600e3 || !listaCompleta())) await baixarEstacoes(true);
  } finally {
    S.syncing = false; setSyncMsg('');
    atualizarRede();
  }
  if (manual || okV || okF || falhas) {
    if (falhas) toast(`Envio incompleto: ${ultimoErro}`, 6000);
    else if (okV || okF) toast(`Enviado: ${okV} vistoria(s), ${okF} foto(s).`);
    else if (manual) toast('Nada pendente para enviar.');
  }
  if (S.view === 'home') renderHome();
}
function setSyncMsg(m) { S.syncMsg = m; const el = $('#syncmsg'); if (el) el.textContent = m; }

// ------------------------------------------------------------------ Telas
const app = () => $('#app');

// Senha recusada pelo servidor (trocada em outro aparelho ou reiniciada pelo coordenador).
// Pede novo login; vistorias e fotos guardadas no aparelho são mantidas.
async function sessaoInvalida() {
  if (!S.user || S.view === 'login') return;
  const mat = S.user.matricula;
  S.user = null;
  try { await DB.del('meta', 'usuario'); } catch { /* */ }
  renderLogin('Sua senha foi alterada ou não é mais válida. Entre novamente com a senha atual. As vistorias guardadas neste aparelho foram mantidas.', mat);
}

function renderLogin(erro, matricula = '') {
  S.view = 'login';
  app().innerHTML = `
    <section class="card">
      <h1>Entrar</h1>
      <p class="muted">Use a matrícula e o PIN cadastrados pelo coordenador. O primeiro acesso precisa de internet; depois o app funciona offline.</p>
      <form id="flogin" autocomplete="on">
        <label>Matrícula<input name="matricula" value="${esc(matricula)}" required autocapitalize="characters" autocomplete="username"></label>
        <label>PIN<input name="pin" type="password" inputmode="numeric" required autocomplete="current-password"></label>
        ${erro ? `<p class="erro">${esc(erro)}</p>` : ''}
        <button class="btn primary big" type="submit">Entrar</button>
      </form>
      ${suporteHTML(true)}
    </section>`;
  $('#flogin').onsubmit = async (ev) => {
    ev.preventDefault();
    const fd = new FormData(ev.target);
    const matricula = String(fd.get('matricula')).trim().toUpperCase(), pin = String(fd.get('pin')).trim();
    const btn = ev.target.querySelector('button');
    btn.disabled = true; btn.textContent = 'Verificando…';
    try {
      const j = await api('login', { matricula, pin });
      S.user = { matricula, pin, nome: j.nome, trocarSenha: !!j.trocarSenha };
      await DB.put('meta', S.user, 'usuario');
      await baixarEstacoes(true);
      if (S.user.trocarSenha) return renderSenha();
      renderHome();
    } catch (e) { renderLogin(e.message); }
  };
}

function renderSenha(erro) {
  S.view = 'senha';
  app().innerHTML = `
    <section class="card">
      <h1>Crie sua senha</h1>
      <p class="muted">Olá, ${esc(S.user.nome)}. No primeiro acesso, troque a senha inicial por uma senha só sua (4 a 8 números).</p>
      <form id="fsenha">
        <label>Nova senha<input name="nova" type="password" inputmode="numeric" pattern="[0-9]*" minlength="4" maxlength="8" required autocomplete="new-password"></label>
        <label>Repita a nova senha<input name="conf" type="password" inputmode="numeric" pattern="[0-9]*" minlength="4" maxlength="8" required autocomplete="new-password"></label>
        ${erro ? `<p class="erro">${esc(erro)}</p>` : ''}
        <button class="btn primary big block" type="submit">Salvar senha</button>
      </form>
    </section>`;
  $('#fsenha').onsubmit = async (ev) => {
    ev.preventDefault();
    const fd = new FormData(ev.target);
    const nova = String(fd.get('nova')).trim(), conf = String(fd.get('conf')).trim();
    if (!/^\d{4,8}$/.test(nova)) return renderSenha('Use de 4 a 8 números.');
    if (nova !== conf) return renderSenha('As senhas não são iguais.');
    if (nova === '1234') return renderSenha('Escolha uma senha diferente da inicial.');
    const btn = ev.target.querySelector('button');
    btn.disabled = true; btn.textContent = 'Salvando…';
    try {
      await api('senha', { nova });
      S.user = { ...S.user, pin: nova, trocarSenha: false };
      await DB.put('meta', S.user, 'usuario');
      toast('Senha alterada. Use a nova senha nos próximos acessos.');
      renderHome();
    } catch (e) { renderSenha(e.message); }
  };
}

// Painel: quantas estações restam (técnico) e o andamento da equipe.
// Situações em ordem (a fazer → em andamento → a enviar → concluída) = escala de um só tom.
function painel(minhas, statusEst, vs) {
  if (!S.estacoes.length || !listaCompleta()) return '';
  const pct = (a, b) => { if (!b || !a) return 0; const p = Math.round((a / b) * 100); return p === 0 ? '<1' : p; };
  // GMG encontrado no local? (planilha ou vistoria enviada deste aparelho)
  const peloApp = (e) => statusEst(e)[0] === 'enviada';
  const comGmg = (e) => peloApp(e)
    ? (e.feitos || []).some((f) => /^Sim/.test(f.sit || '')) || vs.some((v) => v.estacao === e.id && v.status === 'enviada' && /^Sim/.test(v.dados?.gmg_situacao || ''))
    : /^(SIM|PARCIAL)/i.test(e.ext?.sit || '');                      // vistoria informada no cronograma
  const tot = S.estacoes.length;
  const feitasL = S.estacoes.filter((e) => peloApp(e) || e.ext);
  const nExt = feitasL.filter((e) => !peloApp(e)).length;
  const nSemAcesso = S.estacoes.filter((e) => statusEst(e)[0] === 'semacesso').length;
  const feitas = feitasL.length, com = feitasL.filter(comGmg).length, sem = feitas - com, faltam = tot - feitas;
  // Pizza em anel: com GMG · sem GMG · faltam (trilho)
  const R = 52, C = 2 * Math.PI * R;
  let ini = 0;
  const fatia = (n, cls, rot) => {
    if (!n) return '';
    const len = Math.max((n / tot) * C - 2, 3), out = `<circle cx="70" cy="70" r="${R}" class="${cls}" stroke-dasharray="${len} ${C}" stroke-dashoffset="${-ini}" transform="rotate(-90 70 70)"><title>${rot}: ${n}</title></circle>`;
    ini += (n / tot) * C; return out;
  };
  const pizza = `<svg class="pizza" viewBox="0 0 140 140" role="img" aria-label="${feitas} de ${tot} estações vistoriadas; ${com} com GMG, ${sem} sem GMG; faltam ${faltam}">
      <circle cx="70" cy="70" r="${R}" class="fatia-resto"><title>A vistoriar: ${faltam - nSemAcesso}</title></circle>
      ${fatia(com, 'fatia-com', 'Vistoriadas com GMG')}${fatia(sem, 'fatia-sem', 'Vistoriadas sem GMG')}${fatia(nSemAcesso, 'fatia-acesso', 'Sem acesso / acesso restrito')}
      <text x="70" y="68" class="pizza-pct">${pct(feitas, tot)}%</text>
      <text x="70" y="88" class="pizza-sub">vistoriado</text>
    </svg>`;
  const kpi = (n, l, cls = '') => `<div class="kpi ${cls}"><b>${n}</b><span>${l}</span></div>`;
  let html = `<div class="painel-titulo">Vistorias da equipe</div>
    <div class="kpis">${kpi(tot, 'Estações a vistoriar')}${kpi(feitas, 'Já vistoriadas')}${kpi(com, 'Com GMG no local')}${kpi(faltam, 'Faltam vistoriar', 'kpi-faltam')}
      <div class="kpi kpi-acesso"><b>${nSemAcesso}</b><span>Sem acesso / acesso restrito <small>(incluídas em Faltam)</small></span></div></div>
    <div class="pizza-wrap">${pizza}
      <ul class="legenda-pizza">
        <li><i class="sw fatia-com-sw"></i>Com GMG <b>${com}</b></li>
        <li><i class="sw fatia-sem-sw"></i>Sem GMG <b>${sem}</b></li>
        <li><i class="sw fatia-acesso-sw"></i>Sem acesso <b>${nSemAcesso}</b></li>
        <li><i class="sw seg0"></i>A vistoriar <b>${faltam - nSemAcesso}</b></li>
      </ul></div>
    <p class="painel-nota">Sem GMG = retirado pela Oi ou furtado/vandalizado.${nExt ? ` Inclui ${nExt} ${nExt === 1 ? 'vistoria informada' : 'vistorias informadas'} no cronograma (fora do app).` : ''}</p>`;
  if (minhas.length) {
    const mf = minhas.filter((e) => statusEst(e)[0] === 'enviada').length;
    html += `<div class="minhas-resumo"><span>Minhas estações</span>
      <span><b>${mf}</b> ${mf === 1 ? 'feita' : 'feitas'} · <b>${minhas.length - mf}</b> ${minhas.length - mf === 1 ? 'falta' : 'faltam'} <span class="muted">(de ${minhas.length})</span></span></div>`;
  }
  return `<section class="card painel">${html}</section>`;
}

// Suporte ao App: abre o WhatsApp com mensagem pronta
function suporteHTML(compacto) {
  const sp = CFG.SUPORTE; if (!sp) return '';
  const url = `https://wa.me/${sp.whatsapp}?text=${encodeURIComponent(sp.mensagem || '')}`;
  return compacto
    ? `<p class="suporte-login">Problemas para entrar? <a href="${url}" target="_blank" rel="noopener">💬 Suporte: ${esc(sp.nome)} ${esc(sp.telefone)}</a></p>`
    : `<a class="card suporte" href="${url}" target="_blank" rel="noopener">
        <span class="suporte-ico">💬</span>
        <span class="suporte-txt"><b>Suporte ao App</b><span>Contatar ${esc(sp.nome)} · <span class="nowrap">${esc(sp.telefone)}</span></span></span>
        <span class="btn small suporte-btn">WhatsApp</span></a>`;
}

async function renderHome() {
  if (!S.user) return renderLogin();
  S.view = 'home'; S.v = null; GPS.stop();
  const [vs, fs] = await Promise.all([DB.all('vistorias'), DB.all('fotos')]);
  const fotosPor = {};
  for (const f of fs) (fotosPor[f.vistoriaId] ||= { tot: 0, pend: 0 }), fotosPor[f.vistoriaId].tot++, f.enviada || fotosPor[f.vistoriaId].pend++;
  vs.sort((a, b) => (b.atualizadoEm || '').localeCompare(a.atualizadoEm || ''));
  const rasc = vs.filter((v) => v.status === 'rascunho');
  const pend = vs.filter((v) => v.status === 'pendente');
  const env = vs.filter((v) => v.status === 'enviada').slice(0, 30);
  const fotosPend = pend.reduce((s, v) => s + (fotosPor[v.id]?.pend || 0), 0);
  let armaz = '';
  try { const e = await navigator.storage?.estimate?.(); if (e) armaz = `${(e.usage / 1048576).toFixed(0)} MB usados no aparelho`; } catch { /* opcional */ }
  if (!S.user || S.view !== 'home') return;   // sessão encerrada ou outra tela aberta enquanto carregava

  const item = (v) => {
    const fp = fotosPor[v.id] || { tot: 0, pend: 0 };
    const est = S.estMap.get(v.estacao);
    return `<button class="item" data-act="abrir" data-id="${v.id}">
      <div class="item-main"><strong>${esc(v.estacao || 'Sem estação')}</strong> <span class="muted">· GMG ${esc(v.gmgNum)}</span>
        <div class="muted small">${esc(est?.nome || '')}</div>
        <div class="muted small">${fmtData(v.atualizadoEm)} · ${fp.tot} foto(s)${fp.pend && v.status !== 'rascunho' ? `, ${fp.pend} a enviar` : ''}</div>
        ${v.erroEnvio && v.status === 'pendente' ? `<div class="erro small">⚠ ${esc(v.erroEnvio)}</div>` : ''}
      </div>
      <span class="badge ${v.status}">${{ rascunho: 'Rascunho', pendente: 'A enviar', enviada: 'Enviada' }[v.status]}</span>
    </button>`;
  };

  const minhas = S.estacoes.filter((e) => e.tec && e.tec === String(S.user.matricula).toUpperCase())
    .sort((a, b) => dataBR(a.data).localeCompare(dataBR(b.data)) || a.id.localeCompare(b.id));
  const statusEst = (e) => {
    const lv = vs.filter((v) => v.estacao === e.id);
    const okLocal = lv.filter((v) => v.status === 'enviada' && !semAcesso(v));
    const okPlan = (e.feitos || []).filter((f) => !SEM_ACESSO.test(f.sit || ''));
    const feitosSet = new Set([...okLocal.map((v) => Number(v.gmgNum)), ...okPlan.map((f) => Number(f.n))]);
    const env = feitosSet.size;
    const qtd = e.qtd || 1;
    if (env >= qtd) return ['enviada', 'Concluída'];
    const tentou = lv.some((v) => v.status === 'enviada' && semAcesso(v)) || (e.feitos || []).some((f) => SEM_ACESSO.test(f.sit || ''));
    if (tentou && !lv.some((v) => v.status !== 'enviada')) return ['semacesso', 'Sem acesso'];
    if (lv.some((v) => v.status === 'pendente')) return ['pendente', 'A enviar'];
    if (lv.some((v) => v.status === 'rascunho')) return ['rascunho', 'Em andamento'];
    if (env) return ['pendente', `${env}/${qtd} GMG`];
    return ['', 'A fazer'];
  };
  const minhasHTML = minhas.length ? `
    <details class="card sec" ${minhas.some((e) => statusEst(e)[0] !== 'enviada') ? 'open' : ''}>
      <summary><span>Minhas estações</span><span class="muted small">${minhas.filter((e) => statusEst(e)[0] === 'enviada').length}/${minhas.length} concluídas</span></summary>
      <div class="list mt8">${minhas.map((e, i, arr) => {
        const proxima = arr.find((x) => !['enviada', 'pendente'].includes(statusEst(x)[0])) === e;
        const [cls, txt] = statusEst(e);
        const pot = (e.gmgs || []).map((g) => g.potencia).filter(Boolean).join(' + ');
        return `<button class="item est ${cls || 'afazer'} ${proxima ? 'proxima' : ''}" data-act="iniciar" data-est="${esc(e.id)}">
          ${proxima ? '<span class="tag-proxima">Próxima</span>' : ''}
          <div class="item-main"><strong>${esc(e.id)}</strong>
            <div class="muted small">${esc(e.loc || '')}${e.data ? ' · prevista ' + esc(e.data) : ''}</div>
            <div class="muted small">${e.qtd > 1 ? e.qtd + ' GMG · ' : ''}${pot ? pot + ' kVA' : ''}</div>
            ${(e.feitos || []).length ? `<div class="ok small">✓ Na planilha: ${e.feitos.map((f) => `GMG ${f.n}${f.em ? ' em ' + esc(String(f.em).slice(0, 10)) : ''}${f.tec ? ' por ' + esc(f.tec) : ''}`).join('; ')}</div>` : ''}</div>
          <span class="badge ${cls || 'afazer'}">${txt}</span></button>`;
      }).join('')}</div>
    </details>`
    : !S.estacoes.length ? ''
    : !listaCompleta()
      ? `<section class="card small"><b>Minhas estações</b><p class="aviso">A lista deste aparelho está desatualizada. Com internet, toque em "Atualizar lista" abaixo.</p></section>`
      : `<section class="card small"><b>Minhas estações</b><p class="muted">Nenhuma estação designada à matrícula ${esc(S.user.matricula)} na planilha. Use "Nova vistoria" e digite o código da estação.</p></section>`;

  const painelHTML = painel(minhas, statusEst, vs);

  app().innerHTML = `
    ${painelHTML}
    <section class="card sync ${pend.length ? 'has-pend' : ''}">
      <div class="row between">
        <div>
          <div class="big-num">${pend.length} <small>vistoria(s) a enviar</small></div>
          <div class="muted small">${fotosPend} foto(s) pendente(s) · última sincronização: ${fmtData(S.ultimaSync)}</div>
          <div id="syncmsg" class="small">${esc(S.syncMsg)}</div>
        </div>
        <button class="btn" data-act="sync" ${S.syncing ? 'disabled' : ''}>⟳ Enviar</button>
      </div>
    </section>
    <button class="btn primary big block" data-act="nova">＋ Nova vistoria</button>
    ${minhasHTML}
    ${rasc.length ? `<h2>Rascunhos</h2><div class="list">${rasc.map(item).join('')}</div>` : ''}
    ${pend.length ? `<h2>Aguardando envio</h2><div class="list">${pend.map(item).join('')}</div>` : ''}
    ${env.length ? `<h2>Enviadas</h2><div class="list">${env.map(item).join('')}</div>` : ''}
    ${!vs.length ? '<p class="muted center pad">Nenhuma vistoria ainda.</p>' : ''}
    ${suporteHTML(false)}
    <section class="card small muted">
      <div class="row between"><span>${S.estacoes.length} estações no aparelho<br>atualizado ${fmtData(S.estAtualizadoEm)}</span>
      <button class="btn small" data-act="estacoes">Atualizar lista</button></div>
      <hr>
      <div class="row between"><span>${esc(S.user.nome)} (${esc(S.user.matricula)})<br>${armaz} · v${VERSAO}</span>
      <button class="btn small ghost" data-act="sair">Sair</button></div>
    </section>`;
}

async function novaVistoria(estacao = '', gmgNum = 1) {
  const v = {
    id: uid(), status: 'rascunho', criadoEm: agoraISO(), atualizadoEm: agoraISO(),
    estacao, gmgNum, gps: null, dados: {}, conf: {}, enviadoDados: false,
  };
  await DB.put('vistorias', v);
  abrirVistoria(v.id);
}

async function abrirVistoria(id, opts = {}) {
  const v = await DB.get('vistorias', id);
  if (!v) return renderHome();
  migrarSituacao(v);
  S.view = 'form'; S.v = v; S.podeReabrir = !!opts.podeReabrir; S.gpsManual = false;
  const ro = v.status !== 'rascunho';
  if (!ro && !v.gps?.manual) GPS.start();   // coordenada manual: GPS do aparelho fica desligado

  const campo = (c) => {
    const val = v.dados[c.k] ?? '';
    const lab = `${esc(c.l)}${c.req ? ' <b class="req">*</b>' : ''}`;
    const dis = ro ? 'disabled' : '';
    let inp;
    if (c.t === 'select') inp = `<select data-k="${c.k}" ${dis}><option value="">Selecione…</option>${c.op.map((o) => `<option ${o === val ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
    else if (c.t === 'textarea') inp = `<textarea data-k="${c.k}" rows="3" ${dis}>${esc(val)}</textarea>`;
    else if (c.t === 'number') inp = `<input data-k="${c.k}" type="text" inputmode="decimal" value="${esc(val)}" ${dis}>`;
    else if (c.t === 'month') inp = `<input data-k="${c.k}" type="month" value="${esc(val)}" ${dis}>`;
    else inp = `<input data-k="${c.k}" type="text" value="${esc(val)}" autocapitalize="characters" ${dis}>`;
    return `<label class="campo">${lab}${inp}</label>`;
  };

  app().innerHTML = `
    <div class="estbar sticky-top">
      <button class="btn ghost estbar-voltar" data-act="voltar" aria-label="Voltar">←</button>
      <div class="estbar-main"><div class="estbar-id" id="estbarId"></div><div class="estbar-sub" id="estbarSub"></div></div>
      <span class="badge ${v.status}">${{ rascunho: 'Rascunho', pendente: 'A enviar', enviada: 'Enviada' }[v.status]}</span>
    </div>
    ${v.status === 'enviada' ? `<p class="card small muted mt0">Somente visualização. Registrada em ${fmtData(v.finalizadoEm)}${v.tecnicoRegistro ? ' por ' + esc(v.tecnicoRegistro) : ''}.${S.podeReabrir ? ' Para alterar, toque em "Reabrir para edição": ao reenviar, a mesma linha da planilha será atualizada.' : ''}</p>` : ''}
    <section class="card">
      <h2 class="mt0">Identificação</h2>
      <label class="campo">Estação (UF-LOC-EST) <b class="req">*</b>
        <input id="estacao" list="lista-est" value="${esc(v.estacao)}" placeholder="ex.: MG-PCS-MOR" autocapitalize="characters" autocomplete="off" spellcheck="false" ${ro ? 'disabled' : ''}>
      </label>
      <datalist id="lista-est">${ro ? '' : S.estacoes.map((e) => `<option value="${esc(e.id)}">${esc(e.nome || e.loc || '')}</option>`).join('')}</datalist>
      <div id="estinfo" class="small"></div>
      <p class="dica-estacao" id="dicaEstacao" hidden>Escolha a estação para continuar a vistoria.</p>
      <div id="alertaFeita" hidden></div>
      <div class="dep-est">
      <label class="campo">Nº do GMG na estação
        <select id="gmgNum" ${ro ? 'disabled' : ''}>${[1, 2, 3, 4, 5, 6].map((n) => `<option ${n == v.gmgNum ? 'selected' : ''}>${n}</option>`).join('')}</select>
      </label>
      ${CFG.SECOES.filter((s) => s.topo).map((s) => s.campos.map(campo).join('')).join('')}
      <div class="campo campo-titulo">Coordenadas da estação <b class="req">*</b></div>
      <div id="gpsbox" class="gps"></div>
      </div>
    </section>
    <section class="card dep-est" id="conf"></section>
    ${CFG.SECOES.filter((s) => !s.topo).map((s, i) => `
      <details class="card sec dep-est" open>
        <summary><span>${esc(s.titulo)}</span><span class="muted small" data-cnt="${s.id}"></span></summary>
        <div class="grid">${s.campos.map(campo).join('')}</div>
      </details>`).join('')}
    <section class="card dep-est">
      <h2 class="mt0">Fotos</h2>
      <p class="muted small">As fotos ficam separadas em duas pastas no Drive: <b>GMG</b> e <b>Outros equipamentos</b>. Se não houver mais GMG, fotografe o local onde ficava ou a carcaça que sobrou. Cada foto recebe um carimbo com estação, coordenadas GPS, data/hora e técnico.</p>
      <div id="fotos"></div>
    </section>
    <div class="acoes">
      ${ro ? `
        ${v.status === 'pendente' || S.podeReabrir
          ? `<button class="btn" data-act="voltar">Cancelar</button><button class="btn primary" data-act="reabrir">Reabrir para edição</button>`
          : `<button class="btn primary" data-act="voltar">Voltar</button>`}`
      : `
        <button class="btn danger ghost" data-act="excluir">Excluir</button>
        <button class="btn primary dep-est" data-act="finalizar">Finalizar ✓</button>`}
    </div>`;

  atualizarEstInfo();
  atualizarGpsBox();
  atualizarContadores();
  renderConf();
  renderFotos();
  atualizarBloqueio();
}

// Valores distintos da coluna na planilha GMG_BASE (sem repetir grafias, mais frequentes primeiro)
function opcoesDaBase(it) {
  const cont = new Map();
  for (const e of S.estacoes) for (const g of e.gmgs || []) {
    const x = limpaBase(g[it.base]);
    if (!x) continue;
    const k = norm(x);
    const o = cont.get(k) || { n: 0, grafias: new Map() };
    o.n++; o.grafias.set(x, (o.grafias.get(x) || 0) + 1);
    cont.set(k, o);
  }
  return [...cont.values()].sort((a, b) => b.n - a.n)
    .map((o) => [...o.grafias.entries()].sort((a, b) => b[1] - a[1])[0][0]);
}

function renderConf() {
  const el = $('#conf'); if (!el || !S.v) return;
  const v = S.v, ro = v.status !== 'rascunho';
  v.conf ||= {};
  const chave = v.estacao + '#' + v.gmgNum;
  if (!ro && v.confChave && v.confChave !== chave && Object.keys(v.conf).length) {   // trocou estação/GMG: reinicia
    for (const it of CFG.CONFERIR) delete v.dados[it.k];
    v.conf = {}; v.edit = {};
  }
  if (v.confChave !== chave) { v.confChave = chave; if (!ro) salvarVistoria(); }
  if (!CFG.PADRAO_ESTACAO.test(v.estacao || '')) {
    el.innerHTML = '<h2 class="mt0">Conferência com a planilha</h2><p class="muted">Escolha a estação para ver os dados do GMG.</p>';
    return;
  }
  const temBase = !!baseGmg(v);
  if (gmgAusente(v)) {
    el.innerHTML = `<h2 class="mt0">Conferência com a planilha</h2>
      <p class="aviso">${semAcesso(v) ? 'Local sem acesso: a conferência não é necessária. Descreva o motivo em Observações e, se possível, fotografe a fachada ou o acesso.' : 'GMG não está mais no local: a conferência não é necessária. Registre nas fotos o local onde ficava ou a carcaça, e descreva em Observações.'}</p>`;
    return;
  }
  const semBase = !S.estacoes.some((e) => e.gmgs && e.gmgs.length)
    ? 'A lista de estações deste aparelho está sem os dados da planilha GMG_BASE. Com internet, volte à tela inicial e toque em "Atualizar lista". Se continuar, avise o coordenador (servidor desatualizado).'
    : 'Este GMG não está na planilha GMG_BASE. Levante os itens em campo.';
  const feitos = CFG.CONFERIR.filter((it) => v.conf[it.k]).length;
  v.edit ||= {};
  const proximo = ro ? null : CFG.CONFERIR.find((it) => !v.conf[it.k] || v.edit[it.k]);
  el.innerHTML = `
    <div class="row between"><h2 class="mt0">Conferência com a planilha <b class="req">*</b></h2><span class="small ${feitos < CFG.CONFERIR.length && !ro ? 'conf-faltam' : 'muted'}">${feitos < CFG.CONFERIR.length && !ro ? `${CFG.CONFERIR.length - feitos} ${CFG.CONFERIR.length - feitos === 1 ? 'falta' : 'faltam'}` : `${feitos}/${CFG.CONFERIR.length}`}</span></div>
    <p class="muted small mt0">${ro ? '' : '<b class="obrig-txt">Todos os itens são obrigatórios.</b> '}${temBase ? 'Para cada item, confirme o valor da planilha, corrija conforme a placa/equipamento ou marque "Não identificado".' : `<span class="aviso">${semBase}</span>`}</p>
    ${CFG.CONFERIR.map((it) => {
      const bv = itemBase(it, v);
      const st = situacao(it, v);
      const val = v.dados[it.k] ?? '';
      const editando = (v.conf[it.k] === 'corr' || v.conf[it.k] === 'lev') && v.edit[it.k];
      let corpo;
      if (!v.conf[it.k]) {
        corpo = ro ? '<div class="muted">Não conferido</div>' : `<div class="row gap">
          ${bv ? `<button class="btn small primary" data-act="conf-ok" data-k="${it.k}">✓ Confirma</button>
                  <button class="btn small" data-act="conf-corr" data-k="${it.k}">✎ Corrigir</button>`
               : `<button class="btn small primary" data-act="conf-corr" data-k="${it.k}">✎ Preencher</button>`}
          <button class="btn small ghost" data-act="conf-ni" data-k="${it.k}">Não identificado</button></div>`;
      } else if (editando && !ro) {
        const ops = it.lista ? opcoesDaBase(it) : null;
        const usarLista = ops && ops.length && !v.outro?.[it.k];
        const campoHTML = usarLista
          ? `<select data-ck="${it.k}"><option value="">Selecione…</option>${[...ops, ...(val && !ops.includes(val) ? [val] : [])].map((o) => `<option ${o === val ? 'selected' : ''}>${esc(o)}</option>`).join('')}<option value="__outro">✎ Outro (digitar)</option></select>`
          : `<input data-ck="${it.k}" ${it.t === 'number' ? 'inputmode="decimal"' : 'autocapitalize="characters"'} ${it.sug ? `list="sug-${it.k}"` : ''} value="${esc(val)}" placeholder="Valor encontrado em campo">`;
        corpo = `${campoHTML}
          ${it.sug ? `<datalist id="sug-${it.k}">${it.sug.map((o) => `<option value="${esc(o)}">`).join('')}</datalist>` : ''}
          <div class="row between small"><span class="aviso">${bv ? 'Corrigindo o valor da planilha' : 'Valor levantado em campo'}</span>
          <span class="row" style="gap:8px"><button class="btn small ghost" data-act="conf-alt" data-k="${it.k}">Cancelar</button>
          <button class="btn small primary" data-act="conf-salvar" data-k="${it.k}">✓ OK</button></span></div>`;
      } else {
        const txt = st === 'ni' ? 'Não identificado em campo' : `${SIT[st]}: <b>${esc(val)}</b>`;
        corpo = `<div class="row between"><span class="${st === 'ok' ? 'ok' : st === 'ni' ? 'muted' : 'aviso'}">${st === 'ok' ? '✓ ' : ''}${txt}</span>
          ${ro ? '' : `<button class="btn small ghost" data-act="conf-alt" data-k="${it.k}">Alterar</button>`}</div>`;
      }
      return `<div class="ci ${v.conf[it.k] && !v.edit[it.k] ? 'feito' : ''} ${proximo === it ? 'atual' : ''} ${!ro && !v.conf[it.k] && proximo !== it ? 'espera' : ''}">
        <div class="ci-lab">${esc(it.l)} <b class="req">*</b></div>
        <div class="ci-base">Planilha: ${bv ? `<b>${esc(bv)}</b>` : '<span class="muted">sem informação</span>'}</div>
        ${corpo}</div>`;
    }).join('')}`;
}

function atualizarEstBar() {
  const a = $('#estbarId'), b = $('#estbarSub'); if (!a || !S.v) return;
  const e = S.estMap.get(S.v.estacao);
  a.textContent = S.v.estacao || 'Nova vistoria';
  b.textContent = S.v.estacao ? [e?.loc || e?.nome || '', `GMG ${S.v.gmgNum}`].filter(Boolean).join(' · ') : 'Escolha a estação abaixo';
}

function atualizarEstInfo() {
  atualizarEstBar();
  const el = $('#estinfo'); if (!el || !S.v) return;
  const id = S.v.estacao;
  if (!id) { el.innerHTML = '<span class="muted">Digite ou escolha a estação.</span>'; return; }
  const e = S.estMap.get(id);
  if (!CFG.PADRAO_ESTACAO.test(id)) { el.innerHTML = '<span class="erro">Formato esperado: UF-LOC-EST (ex.: MG-PCS-MOR)</span>'; return; }
  if (!e) { el.innerHTML = '<span class="aviso">⚠ Estação não está na lista cadastrada – será registrada mesmo assim.</span>'; return; }
  let d = '';
  const p = S.v.gps || GPS.last;
  if (p && e.lat && e.lon) {
    const km = distKm(p, { lat: +e.lat, lon: +e.lon });
    d = km > CFG.DISTANCIA_ALERTA_KM
      ? ` · <span class="aviso">⚠ você está a ${km.toFixed(1)} km da coordenada cadastrada</span>`
      : ` · <span class="ok">✓ ${Math.round(km * 1000)} m da estação</span>`;
  }
  const q = e.qtd || 1;
  const b = baseGmg(S.v);
  el.innerHTML = `<span class="ok">✓</span> ${esc(e.nome || e.loc || '')}${e.nome && e.loc ? ' – ' + esc(e.loc) : ''}${d}
    ${e.end ? `<div class="muted">${esc(e.end)}</div>` : ''}
    <div class="muted">${q > 1 ? `<b>Esta estação tem ${q} GMG</b> – faça uma vistoria para cada. ` : ''}${e.data ? 'Prevista: ' + esc(e.data) : ''}</div>
    ${b && !registroExistente() ? `<div class="muted">Base do GMG ${S.v.gmgNum}: ${esc(b.potencia || '?')} kVA · motor ${esc(b.mot_fab || '?')}. Confira os dados abaixo.</div>`
        : (e.gmgs && e.gmgs.length ? `<div class="aviso">Sem dados na base para o GMG ${S.v.gmgNum}.</div>` : '')}`;
}

function atualizarGpsBox() {
  const el = $('#gpsbox'); if (!el || !S.v) return;
  const v = S.v, ro = v.status !== 'rascunho';
  const g = v.gps;
  const atual = GPS.last;
  let html = g
    ? `📍 <strong>${g.lat.toFixed(6)}, ${g.lon.toFixed(6)}</strong> <span class="muted">${g.manual ? '(informada manualmente)' : `(±${g.acc} m)`}</span>`
    : '<span class="aviso">📍 Posição da vistoria ainda não registrada</span>';
  if (!ro && S.gpsManual) {
    html += `<div class="gps-manual">
      <label>Latitude<span class="coord"><input id="gpsLat" type="text" inputmode="text" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="-21.787800" value="${g?.manual ? g.lat.toFixed(6) : ''}">
        <button type="button" class="btn small sinal" data-act="sinal" data-alvo="gpsLat" aria-label="Trocar sinal">±</button></span></label>
      <label>Longitude<span class="coord"><input id="gpsLon" type="text" inputmode="text" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="-46.561300" value="${g?.manual ? g.lon.toFixed(6) : ''}">
        <button type="button" class="btn small sinal" data-act="sinal" data-alvo="gpsLon" aria-label="Trocar sinal">±</button></span></label>
      <p class="muted small">Graus decimais. Use o botão <b>±</b> para o sinal de menos. Pode colar os dois juntos no campo Latitude, como no Google Maps: <i>-21.7878, -46.5613</i></p>
      <div class="row gap"><button class="btn small ghost" data-act="gpsman-cancel">Cancelar</button>
      <button class="btn small primary" data-act="gpsman-ok">✓ Usar estas coordenadas</button></div></div>`;
  } else if (!ro && g?.manual) {
    html += `<div class="row gap"><button class="btn small" data-act="gpsman">✎ Alterar coordenadas</button>
      <button class="btn small ghost" data-act="gpsauto">📡 Voltar ao GPS do aparelho</button></div>`;
  } else if (!ro) {
    if (GPS.erro && !atual) html += `<div class="erro small">${esc(GPS.erro)}</div>`;
    else if (!atual) html += '<div class="muted small">Buscando sinal GPS… (funciona sem internet; melhor ao ar livre)</div>';
    else html += `<div class="muted small">Sinal atual: ±${atual.acc} m</div>`;
    html += `<div class="row gap"><button class="btn small" data-act="gpsfix" ${atual ? '' : 'disabled'}>Usar posição atual</button>
      <button class="btn small ghost" data-act="gpsman">✎ Informar manualmente</button></div>`;
  }
  el.innerHTML = html;
}

function atualizarContadores() {
  if (!S.v) return;
  for (const s of CFG.SECOES) {
    const el = document.querySelector(`[data-cnt="${s.id}"]`);
    if (!el) continue;
    const n = s.campos.filter((c) => (S.v.dados[c.k] ?? '') !== '').length;
    const faltam = s.campos.filter((c) => c.req && (S.v.dados[c.k] ?? '') === '').length;
    el.innerHTML = `${n}/${s.campos.length}${faltam ? ` <b class="req">· ${faltam} obrig.</b>` : ' ✓'}`;
  }
}

// Miniaturas das fotos que estão no Drive (cache da sessão)
const MINIS = new Map();
let carregandoMinis = null;
async function carregarMinis(v) {
  if (!navigator.onLine || !(v.fotosServidor || []).some((f) => !MINIS.has(f.id)) || carregandoMinis === v.id) return;
  carregandoMinis = v.id;
  try {
    const j = await api('fotos', { vistoriaId: v.id }, 120000);
    for (const f of j.fotos || []) MINIS.set(f.id, f.img);
  } catch (e) { toast('Não foi possível carregar as fotos: ' + e.message, 5000); }
  finally { carregandoMinis = null; }
  if (S.v && S.v.id === v.id) renderFotos();
}

async function verFotoServidor(id) {
  const f = (S.v?.fotosServidor || []).find((x) => x.id === id) || {};
  const ov = document.createElement('div');
  ov.className = 'overlay';
  ov.dataset.act = 'fecharfoto';
  ov.innerHTML = `<img src="${MINIS.get(id) || ''}" alt="">
    <div class="ov-info">${esc(f.categoria || '')}${f.em ? ' · ' + esc(String(f.em).slice(0, 16)) : ''} · <span class="carregando">carregando em tamanho real…</span></div>`;
  raizUI().appendChild(ov);
  try {
    const j = await api('fotoVer', { id }, 120000);
    ov.querySelector('img').src = j.img;
    ov.querySelector('.carregando')?.remove();
  } catch (e) { const c = ov.querySelector('.carregando'); if (c) c.textContent = 'sem internet: mostrando a miniatura'; }
}

const estacaoEscolhida = () => !!S.v && CFG.PADRAO_ESTACAO.test(S.v.estacao || '');
function grupoPasta(catK) {
  const c = CFG.FOTOS.find((x) => x.k === catK);
  return (CFG.GRUPOS_FOTO.find((g) => g.k === (c?.grupo || 'gmg')) || CFG.GRUPOS_FOTO[0]).pasta;
}
// Observações e fotos só liberam depois de escolher a estação
// Vistoria já registrada na planilha para a estação/GMG escolhidos (e não confirmada como nova)
function registroExistente() {
  if (!S.v || S.v.status !== 'rascunho' || S.v.novaConfirmada || S.v.reaberta || !estacaoEscolhida()) return null;   // reaberta = é a própria vistoria registrada
  const e = S.estMap.get(S.v.estacao);
  const doGmg = (e?.feitos || []).filter((x) => Number(x.n) === Number(S.v.gmgNum));
  const f = doGmg.find((x) => !SEM_ACESSO.test(x.sit || '')) || doGmg[doGmg.length - 1];
  return f ? { e, f } : null;
}

function atualizarBloqueio() {
  if (!S.v || S.v.status !== 'rascunho') return;
  const reg = registroExistente();
  const ok = estacaoEscolhida() && !reg;
  // Só a Estação aparece até ser escolhida; o resto da vistoria fica oculto
  document.querySelectorAll('.dep-est').forEach((el) => { el.hidden = !ok; });
  const d = $('#dicaEstacao'); if (d) d.hidden = estacaoEscolhida();
  const al = $('#alertaFeita');
  if (al) {
    al.hidden = !reg;
    if (reg) {
      const { e, f } = reg;
      const qtd = e.qtd || 1;
      const feitosN = new Set((e.feitos || []).filter((x) => !SEM_ACESSO.test(x.sit || '')).map((x) => Number(x.n)));
      const pendenteN = [...Array(qtd)].map((_, i) => i + 1).find((n) => !feitosN.has(n));
      al.innerHTML = `<div class="alerta-feita" role="alert">
        <div class="af-titulo">${SEM_ACESSO.test(f.sit || '') ? '⚠ Tentativa anterior: local sem acesso' : '⚠ Estação já vistoriada'}</div>
        <div class="af-linha">${SEM_ACESSO.test(f.sit || '') ? 'Tentativa' : qtd > 1 ? `GMG ${f.n} vistoriado` : 'Vistoriado'} por</div>
        <div class="af-quem">${esc(f.tec || 'técnico não informado')}</div>
        ${f.em ? `<div class="af-linha">em <b>${esc(String(f.em).slice(0, 16))}</b></div>` : ''}
        <div class="af-botoes">${SEM_ACESSO.test(f.sit || '') ? `
          <button class="btn primary big" data-act="nova-direta">Fazer nova vistoria</button>
          <button class="btn ghost" data-act="verconcluida" data-est="${esc(e.id)}" data-n="${f.n}">👁 Ver tentativa anterior</button>` : `
          <button class="btn primary big" data-act="verconcluida" data-est="${esc(e.id)}" data-n="${f.n}">👁 Visualizar vistoria</button>
          ${pendenteN ? `<button class="btn big" data-act="trocargmg" data-n="${pendenteN}">Vistoriar GMG ${pendenteN}</button>` : ''}
          <button class="btn ghost" data-act="nova-confirmada">Fazer nova vistoria</button>`}
        </div></div>`;
    }
  }
  for (const sec of CFG.SECOES.filter((x) => !x.topo)) for (const c of sec.campos) {
    const el = document.querySelector(`[data-k="${c.k}"]`);
    if (el) { el.disabled = !ok; el.placeholder = ok ? '' : 'Escolha a estação para liberar'; }
  }
}

async function renderFotos() {
  const el = $('#fotos'); if (!el || !S.v) return;
  const ro = S.v.status !== 'rascunho';
  const fotos = await DB.byIndex('fotos', 'vistoriaId', S.v.id);
  fotos.sort((a, b) => a.capturadaEm.localeCompare(b.capturadaEm));
  if (!ro && !estacaoEscolhida()) {
    el.innerHTML = '<p class="bloqueado">🔒 Escolha a estação para liberar as fotos.</p>';
    return;
  }
  const blocoCat = (cat) => {
    const fs = fotos.filter((f) => f.categoria === cat.k);
    const fsv = (S.v.fotosServidor || []).filter((f) => f.k === cat.k && !fotos.some((l) => l.id === f.id));   // a mesma foto guardada no aparelho aparece uma vez só
    const ob = fotoObrigatoria(cat, S.v);
    const tot = fs.length + fsv.length;
    return `<div class="fotocat ${ob ? 'obrig' : ''} ${ob && !tot ? 'falta' : ''}">
      <div class="row between"><span>${esc(rotuloFoto(cat, S.v))}${ob ? ' <b class="req">*</b>' : ''}</span><span class="muted small">${tot || ''}</span></div>
      ${tot ? `<div class="thumbs">${fsv.map((f) => `
        <figure class="th">${MINIS.get(f.id)
          ? `<img src="${MINIS.get(f.id)}" alt="" data-act="versrv" data-id="${esc(f.id)}">`
          : `<div class="th-drive" data-mini="${esc(f.id)}">${navigator.onLine ? 'Carregando…' : 'Foto enviada<br>(sem internet)'}</div>`}
          <figcaption>${esc(String(f.em || '').slice(0, 16))}</figcaption></figure>`).join('')}${fs.map((f) => `
        <figure class="th">
          <img src="${f.thumb}" alt="" data-act="verfoto" data-id="${f.id}">
          <figcaption>${f.enviada ? '☁ enviada' : (f.pos ? '📍' : '⚠ sem GPS')}</figcaption>
          ${!ro && !f.enviada ? `<button class="x" data-act="delfoto" data-id="${f.id}" aria-label="Excluir foto">×</button>` : ''}
        </figure>`).join('')}</div>` : ''}
      ${ro ? '' : `<div class="row gap">
        <button class="btn small" data-act="cam" data-cat="${cat.k}">📷 Câmera</button>
        <button class="btn small ghost" data-act="gal" data-cat="${cat.k}">🖼 Galeria</button></div>`}
    </div>`;
  };
  el.innerHTML = CFG.GRUPOS_FOTO.map((g) => {
    const cats = CFG.FOTOS.filter((c) => (c.grupo || 'gmg') === g.k);
    return `<div class="grupo-foto">
      <h3 class="grupo-titulo">${esc(g.l)}</h3>
      ${ro ? '' : `<p class="grupo-dica">${esc(g.dica)}</p>`}
      ${cats.map(blocoCat).join('')}</div>`;
  }).join('');
  if ((S.v.fotosServidor || []).length) carregarMinis(S.v);
}

const salvarVistoria = debounce(async () => {
  if (!S.v) return;
  S.v.atualizadoEm = agoraISO();
  await DB.put('vistorias', S.v);
}, 400);

// GMG ausente = técnico informou que o GMG foi removido ou só restou a carcaça
const SIT_OPS = CFG.SECOES.flatMap((s) => s.campos).find((c) => c.k === 'gmg_situacao')?.op || [];
// Valores antigos de "GMG no local" (antes da v1.12) convertidos para as opções atuais
const SIT_ANTIGA = { 'Sim, GMG presente': 'Sim', 'Não – GMG removido (só o local)': 'Não (retirado Oi)', 'Só a carcaça / sucata': 'Não (furtado/vandalizado)' };
function migrarSituacao(v) { const x = v?.dados?.gmg_situacao; if (x && SIT_ANTIGA[x]) v.dados.gmg_situacao = SIT_ANTIGA[x]; return v; }
function gmgAusente(v) { const x = v.dados.gmg_situacao; return !!x && !/^Sim/.test(x); }
// "Local sem acesso": tentativa registrada, mas a estação continua a vistoriar
const SEM_ACESSO = /^Local sem acesso/i;
function semAcesso(v) { return SEM_ACESSO.test(v?.dados?.gmg_situacao || ''); }
function fotoObrigatoria(cat, v) {
  return !!cat.req && !(cat.soPresente && gmgAusente(v));
}
function rotuloFoto(cat, v) { return semAcesso(v) && cat.lAcesso ? cat.lAcesso : gmgAusente(v) && cat.lSem ? cat.lSem : cat.l; }
function rotuloCat(k, v) { const c = CFG.FOTOS.find((x) => x.k === k); return c ? rotuloFoto(c, v) : (CAT_LABEL[k] || k); }

function validar(v, fotos) {
  const faltas = [];
  if (!CFG.PADRAO_ESTACAO.test(v.estacao || '')) faltas.push('Estação (formato UF-LOC-EST)');
  for (const it of CFG.CONFERIR) {
    const st = v.conf?.[it.k];
    if (gmgAusente(v)) break;                       // sem GMG no local: conferência opcional
    if (!st) faltas.push(`Conferir: ${it.l}`);
    else if (v.edit?.[it.k]) faltas.push(`Confirmar (OK) a correção: ${it.l}`);
    else if ((st === 'corr' || st === 'lev') && String(v.dados[it.k] ?? '').trim() === '') faltas.push(`Informar valor: ${it.l}`);
  }
  for (const s of CFG.SECOES) for (const c of s.campos) if (c.req && (v.dados[c.k] ?? '') === '') faltas.push(`${s.titulo}: ${c.l}`);
  for (const s of CFG.SECOES) for (const c of s.campos) {
    const val = v.dados[c.k];
    if (c.t === 'number' && val !== undefined && val !== '' && isNaN(Number(String(val).replace(',', '.')))) faltas.push(`${s.titulo}: ${c.l} deve ser número`);
  }
  const avisos = [];
  if (!v.gps) faltas.push('Coordenadas da estação (GPS ou informadas manualmente)');
  if (semAcesso(v) && !String(v.dados.observacoes || '').trim()) faltas.push('Observações: descreva por que não houve acesso ao local');
  for (const cat of CFG.FOTOS) if (fotoObrigatoria(cat, v) && !fotos.some((f) => f.categoria === cat.k) && !(v.fotosServidor || []).some((f) => f.k === cat.k)) faltas.push('Foto: ' + rotuloFoto(cat, v));
  return { faltas, avisos };
}

// ------------------------------------------------------------------ Eventos
let fotoCat = null;

document.addEventListener('click', async (ev) => {
  const b = ev.target.closest('[data-act]');
  if (!b) return;
  const act = b.dataset.act;
  try {
    switch (act) {
      case 'nova': return novaVistoria();
      case 'iniciar': {
        const id = b.dataset.est;
        const lv = (await DB.all('vistorias')).filter((v) => v.estacao === id);
        const r = lv.find((v) => v.status === 'rascunho');
        if (r) return abrirVistoria(r.id);
        const e = S.estMap.get(id);
        const feitos = new Set([...lv.filter((v) => v.status !== 'rascunho' && !semAcesso(v)).map((v) => Number(v.gmgNum)), ...(e?.feitos || []).filter((f) => !SEM_ACESSO.test(f.sit || '')).map((f) => Number(f.n))]);
        let n = 1;
        while (feitos.has(n) && n < (e?.qtd || 1)) n++;
        if (feitos.has(n)) {
          const quem = (e?.qtd || 1) > 1
            ? [...Array(e.qtd)].map((_, i) => `GMG ${i + 1}: ${quemQuando(e, i + 1, lv) || 'não vistoriado'}`).join('\n')
            : `Vistoriada ${quemQuando(e, 1, lv)}.`;
          if (!await dialogo(`${id} já foi vistoriada.\n\n${quem}\n\nDeseja visualizar a vistoria?`, { ok: 'Visualizar', cancelar: 'Cancelar' })) return;
          return abrirConcluida(id, 1);
        }
        return novaVistoria(id, n);
      }
      case 'conf-ok': case 'conf-corr': case 'conf-ni': case 'conf-alt': case 'conf-salvar': {
        const it = CFG.CONFERIR.find((x) => x.k === b.dataset.k);
        S.v.conf ||= {}; S.v.edit ||= {};
        const bv = itemBase(it, S.v);
        if (act === 'conf-salvar') {
          const el = document.querySelector(`[data-ck="${it.k}"]`);
          const val = (el ? el.value : S.v.dados[it.k] ?? '').trim();
          if (val === '__outro') { toast('Digite o valor encontrado.'); return; }
          if (!val) { toast('Digite o valor encontrado, ou toque em Cancelar.'); el?.focus(); return; }
          S.v.dados[it.k] = val; delete S.v.edit[it.k];
        }
        else if (act === 'conf-ok') { S.v.conf[it.k] = 'ok'; S.v.dados[it.k] = bv; delete S.v.edit[it.k]; }
        else if (act === 'conf-corr') { S.v.conf[it.k] = bv ? 'corr' : 'lev'; S.v.dados[it.k] = bv; S.v.edit[it.k] = true; }
        else if (act === 'conf-ni') { S.v.conf[it.k] = 'ni'; S.v.dados[it.k] = ''; delete S.v.edit[it.k]; }
        else { delete S.v.conf[it.k]; delete S.v.edit[it.k]; if (S.v.outro) delete S.v.outro[it.k]; }
        salvarVistoria(); renderConf();
        if (act === 'conf-corr') { const el = document.querySelector(`[data-ck="${it.k}"]`); el?.focus(); el?.select?.(); }
        else document.querySelector('.ci.atual')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
      case 'abrir': return abrirVistoria(b.dataset.id);
      case 'verconcluida': {
        const e = S.estMap.get(b.dataset.est);
        if (S.v && S.v.status === 'rascunho' && Object.keys(S.v.conf || {}).length === 0 && !(await DB.byIndex('fotos', 'vistoriaId', S.v.id)).length) await DB.del('vistorias', S.v.id);
        return abrirConcluida(b.dataset.est, Number(b.dataset.n) || 1);
      }
      case 'versrv': return verFotoServidor(b.dataset.id);
      case 'nova-direta':
        S.v.novaConfirmada = true; salvarVistoria(); atualizarBloqueio(); atualizarEstInfo(); renderFotos();
        return;
      case 'nova-confirmada':
        if (!await dialogo('Fazer uma nova vistoria desta estação? Ela será registrada em uma nova linha na planilha. Para corrigir a vistoria existente, use "Visualizar" e depois "Reabrir para edição".', { ok: 'Fazer nova vistoria', cancelar: 'Voltar' })) return;
        S.v.novaConfirmada = true; salvarVistoria(); atualizarBloqueio(); atualizarEstInfo(); renderFotos();
        return;
      case 'trocargmg':
        S.v.gmgNum = Number(b.dataset.n); $('#gmgNum').value = String(S.v.gmgNum);
        salvarVistoria(); atualizarEstInfo(); renderConf(); atualizarBloqueio(); renderFotos();
        return;
      case 'sync': return sincronizar(true);
      case 'estacoes': await baixarEstacoes(false); return renderHome();
      case 'sair': {
        const pend = (await DB.all('vistorias')).filter((v) => v.status !== 'enviada').length;
        if (pend && !await dialogo(`Há ${pend} vistoria(s) não enviada(s) neste aparelho. Elas continuarão salvas. Sair mesmo assim?`, { ok: 'Sair', cancelar: 'Ficar' })) return;
        S.user = null; await DB.del('meta', 'usuario'); return renderLogin();
      }
      case 'voltar':
        await DB.put('vistorias', { ...S.v, atualizadoEm: agoraISO() });
        if (window.__versaoNova) return location.reload();
        return renderHome();
      case 'gpsman': S.gpsManual = true; GPS.stop(); atualizarGpsBox(); $('#gpsLat')?.focus(); return;
      case 'sinal': {
        const el = document.getElementById(b.dataset.alvo); if (!el) return;
        const t = el.value.trim(); el.value = t.startsWith('-') ? t.slice(1) : '-' + t; el.focus();
        return;
      }
      case 'gpsman-cancel': S.gpsManual = false; if (!S.v.gps?.manual) GPS.start(); atualizarGpsBox(); return;
      case 'gpsman-ok': {
        const c = lerCoordenadas($('#gpsLat').value, $('#gpsLon').value);
        if (c.erro) { toast(c.erro, 5000); return; }
        if (c.aviso && !await dialogo(c.aviso + '\n\nUsar mesmo assim?', { ok: 'Usar', cancelar: 'Corrigir' })) return;
        S.v.gps = { lat: c.lat, lon: c.lon, acc: null, manual: true, em: agoraISO() };
        S.gpsManual = false; salvarVistoria(); atualizarGpsBox(); atualizarEstInfo();
        toast('Coordenadas registradas.');
        return;
      }
      case 'gpsauto':
        GPS.start();
        S.v.gps = GPS.fresh() ? { ...GPS.fresh(), em: agoraISO() } : null;
        salvarVistoria(); atualizarGpsBox(); atualizarEstInfo();
        return;
      case 'gpsfix':
        if (GPS.last) { S.v.gps = { ...GPS.last, em: agoraISO() }; salvarVistoria(); atualizarGpsBox(); atualizarEstInfo(); toast('Posição registrada.'); }
        return;
      case 'cam': case 'gal': {
        if (!CFG.PADRAO_ESTACAO.test(S.v.estacao || '')) { toast('Informe a estação antes de tirar fotos.'); $('#estacao').focus(); return; }
        fotoCat = b.dataset.cat;
        const inp = $(act === 'cam' ? '#camera' : '#galeria');
        inp.value = ''; inp.click();
        return;
      }
      case 'delfoto':
        if (await dialogo('Excluir esta foto?', { ok: 'Excluir', cancelar: 'Cancelar', perigo: true })) { await DB.del('fotos', b.dataset.id); renderFotos(); }
        return;
      case 'verfoto': return verFoto(b.dataset.id);
      case 'fecharfoto': return $('.overlay')?.remove();
      case 'excluir':
        if (!await dialogo('Excluir esta vistoria e todas as fotos dela deste aparelho?', { ok: 'Excluir', cancelar: 'Cancelar', perigo: true })) return;
        for (const f of await DB.byIndex('fotos', 'vistoriaId', S.v.id)) await DB.del('fotos', f.id);
        await DB.del('vistorias', S.v.id);
        return renderHome();
      case 'reabrir':
        if (S.syncing) { toast('Aguarde o envio em andamento terminar.'); return; }
        if (!await dialogo('Reabrir para edição? Ao finalizar de novo, os dados serão reenviados e a linha na planilha será atualizada.', { ok: 'Reabrir', cancelar: 'Cancelar' })) return;
        S.v.status = 'rascunho'; S.v.enviadoDados = false; S.v.erroEnvio = null; S.v.reaberta = true; S.v.atualizadoEm = agoraISO();
        await DB.put('vistorias', S.v);
        return abrirVistoria(S.v.id);
      case 'finalizar': {
        const fotos = await DB.byIndex('fotos', 'vistoriaId', S.v.id);
        if (!S.v.gps && GPS.last) S.v.gps = { ...GPS.last, em: agoraISO() };
        const { faltas, avisos } = validar(S.v, fotos);
        if (faltas.length) { await dialogo('Preencha antes de finalizar:\n\n• ' + faltas.join('\n• ')); return; }
        if (avisos.length && !await dialogo('Atenção:\n\n• ' + avisos.join('\n• ') + '\n\nFinalizar mesmo assim?', { ok: 'Finalizar', cancelar: 'Voltar' })) return;
        S.v.status = 'pendente'; S.v.finalizadoEm = agoraISO(); S.v.atualizadoEm = agoraISO(); S.v.enviadoDados = false; S.v.erroEnvio = null;
        await DB.put('vistorias', S.v);
        toast(navigator.onLine ? 'Vistoria finalizada. Enviando…' : 'Vistoria finalizada. Será enviada quando houver internet.');
        await renderHome();
        sincronizar(false);
        return;
      }
    }
  } catch (e) { console.error(e); toast('Erro: ' + e.message, 6000); }
});

document.addEventListener('input', (ev) => {
  if (S.view !== 'form' || !S.v || S.v.status !== 'rascunho') return;
  const t = ev.target;
  if (t.id === 'estacao') {
    const pos = t.selectionStart;
    t.value = t.value.toUpperCase().replace(/\s+/g, '').replace(/_/g, '-');
    try { t.setSelectionRange(pos, pos); } catch { /* alguns tipos não suportam */ }
    const antes = estacaoEscolhida();
    S.v.estacao = t.value; atualizarEstInfo(); renderConf();
    if (S.v.novaConfirmada && antes) S.v.novaConfirmada = false;   // trocou de estação: vale de novo o aviso
    atualizarBloqueio(); atualizarEstInfo();
    if (antes !== estacaoEscolhida()) renderFotos();
  } else if (t.id === 'gmgNum') { S.v.gmgNum = Number(t.value); S.v.novaConfirmada = false; atualizarEstInfo(); renderConf(); atualizarBloqueio(); }
  else if (t.dataset.k) { S.v.dados[t.dataset.k] = t.value.trim() === '' ? '' : t.value; atualizarContadores(); if (t.dataset.k === 'gmg_situacao') { renderConf(); renderFotos(); } }
  else if (t.dataset.ck) {
    if (t.value === '__outro') {
      const k = t.dataset.ck;
      S.v.outro ||= {}; S.v.outro[k] = true; S.v.dados[k] = '';
      renderConf(); document.querySelector(`[data-ck="${k}"]`)?.focus();
    } else S.v.dados[t.dataset.ck] = t.value;
  }
  else return;
  salvarVistoria();
});
document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Enter' && ev.target.dataset?.ck) { ev.preventDefault(); document.querySelector(`[data-act="conf-salvar"][data-k="${ev.target.dataset.ck}"]`)?.click(); }
});
document.addEventListener('change', (ev) => {
  if (ev.target.id === 'gmgNum' && S.v) { S.v.gmgNum = Number(ev.target.value); S.v.novaConfirmada = false; salvarVistoria(); atualizarEstInfo(); renderConf(); atualizarBloqueio(); }
});

// Safari/iPhone pode recusar gravar "Blob" no IndexedDB: guardamos a foto como dados brutos (ArrayBuffer)
// e, se ainda assim falhar, como texto (data URL). fotoBlob() devolve a foto em qualquer dos formatos.
function fotoBlob(f) {
  if (!f) return null;
  if (f.blob) return f.blob;
  if (f.dados) return new Blob([f.dados], { type: f.tipo || 'image/jpeg' });
  if (f.dataUrl) {
    const [cab, b64] = String(f.dataUrl).split(',');
    const bin = atob(b64), u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return new Blob([u8], { type: (/data:([^;]+)/.exec(cab) || [])[1] || 'image/jpeg' });
  }
  return null;
}
async function guardarFoto(reg, blob) {
  try { return await DB.put('fotos', { ...reg, dados: await blob.arrayBuffer(), tipo: blob.type || 'image/jpeg' }); }
  catch (e1) {
    console.warn('foto como ArrayBuffer falhou, tentando como texto', e1);
    const dataUrl = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = () => rej(fr.error); fr.readAsDataURL(blob); });
    return DB.put('fotos', { ...reg, dataUrl });
  }
}
function explicarErroFoto(e, file) {
  const heic = /heic|heif/i.test(file?.type || '') || /\.hei[cf]$/i.test(file?.name || '');
  if (heic || /ler a imagem/.test(e.message)) {
    return 'O aparelho não conseguiu abrir esta foto (formato HEIC do iPhone).\n\nNo iPhone: Ajustes → Câmera → Formatos → escolha "Mais Compatível" e tire a foto de novo.';
  }
  if (/quota|espaço|storage|blob|object store|UnknownError/i.test(e.name + ' ' + e.message)) {
    return 'Não foi possível guardar a foto no aparelho (' + (e.message || e.name) + ').\n\nVerifique se há espaço livre no celular e se o app não está em uma aba anônima. Se continuar, fale com o suporte.';
  }
  return 'Erro ao processar a foto: ' + (e.message || e.name) + '\n\nSe continuar, fale com o suporte.';
}

async function aoEscolherFotos(ev) {
  const files = [...ev.target.files];
  if (!files.length || !S.v || !fotoCat) return;
  const cat = fotoCat;
  toast(files.length > 1 ? `Processando ${files.length} fotos…` : 'Processando foto…', 2000);
  for (const file of files) {
    try {
      // Câmera: GPS do aparelho. Galeria: localização gravada na foto, se houver.
      // Coordenada da vistoria informada manualmente: vale para as fotos sem localização própria.
      const exif = ev.target.id === 'galeria' ? await lerExif(file) : {};
      const vm = S.v.gps?.manual ? { lat: S.v.gps.lat, lon: S.v.gps.lon, acc: null, origem: 'manual' } : null;
      const pos = exif.pos || vm || GPS.fresh();
      const data = exif.data || agoraISO();
      const r = await processarFoto(file, { estacao: S.v.estacao, gmgNum: S.v.gmgNum, categoria: rotuloCat(cat, S.v), pos, data, tecnico: S.user.nome });
      await guardarFoto({
        id: uid(), vistoriaId: S.v.id, categoria: cat, capturadaEm: data,
        pos: pos ? { lat: pos.lat, lon: pos.lon, acc: pos.acc ?? null, alt: pos.alt ?? null, origem: pos.origem || 'gps' } : null,
        thumb: r.thumb, w: r.w, h: r.h, tamanho: r.blob.size, enviada: false,
      }, r.blob);
      if (!S.v.gps && pos && pos.origem !== 'foto') { S.v.gps = { ...pos, em: data }; salvarVistoria(); atualizarGpsBox(); }
    } catch (e) { console.error('foto', e); await dialogo(explicarErroFoto(e, file)); }
  }
  ev.target.value = '';
  renderFotos();
}
$('#camera').addEventListener('change', aoEscolherFotos);
$('#galeria').addEventListener('change', aoEscolherFotos);

async function verFoto(id) {
  const f = await DB.get('fotos', id);
  if (!f) return;
  const fb = fotoBlob(f);
  if (!fb && f.enviada && navigator.onLine) return verFotoLocalEnviada(f);
  const src = fb ? URL.createObjectURL(fb) : f.thumb;
  const ov = document.createElement('div');
  ov.className = 'overlay';
  ov.dataset.act = 'fecharfoto';
  ov.innerHTML = `<img src="${src}" alt="">
    <div class="ov-info">${esc(CAT_LABEL[f.categoria])} · ${fmtData(f.capturadaEm)}${f.pos ? ` · ${f.pos.lat.toFixed(6)}, ${f.pos.lon.toFixed(6)} ${f.pos.origem === 'manual' ? '(informada)' : f.pos.origem === 'foto' ? '(GPS da foto)' : `(±${f.pos.acc} m)`}` : ' · sem GPS'}
</div>`;
  raizUI().appendChild(ov);
}
async function verFotoLocalEnviada(f) {
  MINIS.set(f.id, MINIS.get(f.id) || f.thumb);
  S.v.fotosServidor = S.v.fotosServidor || [];
  const fake = { id: f.id, categoria: rotuloCat(f.categoria, S.v), em: fmtData(f.capturadaEm) };
  const antes = S.v.fotosServidor; S.v.fotosServidor = [...antes, fake];
  await verFotoServidor(f.id);
  S.v.fotosServidor = antes;
}

GPS.listeners.add(() => {
  if (S.view !== 'form' || !S.v || S.v.status !== 'rascunho') return;
  if (S.gpsManual || S.v.gps?.manual) return;   // digitando ou usando coordenada manual: não mexe na tela
  // Guarda a melhor posição obtida enquanto a vistoria está aberta
  const p = GPS.last;
  if (p && !S.v.gps?.manual && (!S.v.gps || p.acc < S.v.gps.acc)) { S.v.gps = { ...p, em: agoraISO() }; salvarVistoria(); }
  atualizarGpsBox(); atualizarEstInfo();
});

window.addEventListener('online', () => { atualizarRede(); sincronizar(false); });
window.addEventListener('offline', atualizarRede);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sincronizar(false); });
setInterval(() => sincronizar(false), 5 * 60 * 1000);

// ------------------------------------------------------------------ Início
(async function init() {
  atualizarRede();
  if ('serviceWorker' in navigator) {
    // updateViaCache: 'none' → o navegador sempre confere se há sw.js novo no servidor
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' })
      .then((reg) => {
        const checar = () => { if (navigator.onLine) reg.update().catch(() => {}); };
        checar();
        setInterval(checar, 30 * 60 * 1000);
        // ao voltar para o app (sem fechar), procura versão nova
        document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checar(); });
        window.addEventListener('focus', checar);
      })
      .catch((e) => console.warn('SW', e));
    // Quando uma versão nova assume, recarrega para usá-la (os dados ficam no aparelho)
    let recarregou = false;
    const tinhaVersao = !!navigator.serviceWorker.controller;   // na 1ª instalação não recarrega
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (recarregou || !tinhaVersao) return;
      recarregou = true;
      if (S.view === 'form') { window.__versaoNova = true; return toast('Nova versão do app instalada. Ela será usada ao voltar para a tela inicial.', 6000); }
      location.reload();
    });
  }
  try { await navigator.storage?.persist?.(); } catch { /* opcional */ }
  if (window.GMG_ANTES_INICIO) { try { await window.GMG_ANTES_INICIO(); } catch (e) { console.error(e); } }
  try {
    S.user = (await DB.get('meta', 'usuario')) || null;
    const est = await DB.get('meta', 'estacoes');
    if (est) { S.estacoes = est.lista; S.estAtualizadoEm = est.em; indexarEstacoes(); }
    S.ultimaSync = (await DB.get('meta', 'ultimaSync')) || null;
  } catch (e) {
    app().innerHTML = `<p class="erro pad">Não foi possível abrir o armazenamento local: ${esc(e.message)}. Verifique se não está em modo anônimo.</p>`;
    return;
  }
  if (!S.user) return renderLogin();
  if (S.user.trocarSenha) return renderSenha();
  await renderHome();
  sincronizar(false);
})();
