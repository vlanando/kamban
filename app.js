(() => {
const $ = s => document.querySelector(s), auth = $('#auth'), dlg = $('#dlg');
const ST = { todo: 'A Fazer', doing: 'Em Andamento', done: 'Concluído' };
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d } catch { return d } };
const save = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const opts = (o, sel) => Object.entries(o).map(([v, t]) => `<option value="${esc(v)}"${v === (sel ?? '') ? ' selected' : ''}>${esc(t)}</option>`).join('');
let user, S, cfg, syncing = false, problem = '';
const key = () => `tf2:${cfg.repo}:${user.id}`.toLowerCase();
const persist = () => save(key(), S);
const names = () => Object.fromEntries(S.members.map(m => [m, m]));
async function api(path, opt = {}) {
  const r = await fetch('https://api.github.com' + path, { ...opt, cache: 'no-store', headers: { Authorization: 'Bearer ' + cfg.token, Accept: 'application/vnd.github+json' } });
  if (!r.ok) throw Object.assign(new Error(r.status === 401 ? 'Token inválido ou vencido. Saia e entre com um novo.' : 'GitHub recusou o acesso (' + r.status + ')'), { status: r.status });
  return r.json();
}
const b64 = t => { let o = ''; for (const b of new TextEncoder().encode(t)) o += String.fromCharCode(b); return btoa(o) };
const unb64 = t => new TextDecoder().decode(Uint8Array.from(atob(t.replace(/\s/g, '')), c => c.charCodeAt(0)));
async function read() {
  try {
    const f = await api(`/repos/${cfg.repo}/contents/tarefas.json`);
    const content = f.content || (await api(`/repos/${cfg.repo}/git/blobs/${f.sha}`)).content;
    const tasks = JSON.parse(unb64(content)).tasks;
    if (!Array.isArray(tasks)) throw new Error('tarefas.json está inválido');
    return { sha: f.sha, tasks };
  } catch (e) { if (e.status === 404) return { tasks: [] }; throw e }
}
function apply(list, o) {
  const log = [{ at: o.at, by: o.by, action: o.op === 'insert' ? 'criou a tarefa' : o.data?.status ? 'mudou o status' : 'editou a tarefa' }];
  if (o.op === 'insert') return [...list.filter(t => t.id !== o.data.id), { ...o.data, log }];
  if (o.op === 'delete') return list.filter(t => t.id !== o.id);
  return list.map(t => t.id === o.id ? { ...t, ...o.data, log: [...log, ...(t.log || [])].slice(0, 20) } : t);
}
function status() {
  const n = S.queue.length;
  $('#net').textContent = (navigator.onLine ? 'Online' : 'Offline') + (n ? `, ${n} a enviar` : '') + (problem ? `. ${problem}` : '');
}
async function sync() {
  if (!user) return;
  if (syncing || !navigator.onLine) return status();
  syncing = true; const s = S, k = key();
  let ok = false;
  try {
    let remote = await read();
    for (let tries = 0; s.queue.length; ) {
      const sent = s.queue.slice(), tasks = sent.reduce(apply, remote.tasks);
      try {
        const r = await api(`/repos/${cfg.repo}/contents/tarefas.json`, { method: 'PUT', body: JSON.stringify({ message: `TaskFlow: ${sent.length} alteração(ões) de ${sent[0].by}`, content: b64(JSON.stringify({ tasks }, null, 1)), sha: remote.sha }) });
        s.queue.splice(0, sent.length); save(k, s); remote = { sha: r.content.sha, tasks };
      } catch (e) {
        if (![409, 422].includes(e.status) || ++tries > 4) throw e;
        remote = await read(); // alguém salvou antes: reaplica sobre a versão nova
      }
    }
    s.tasks = s.queue.reduce(apply, remote.tasks);
    try { s.members = (await api(`/repos/${cfg.repo}/assignees?per_page=100`)).map(u => u.login) } catch {}
    ok = true; problem = '';
    if (S === s && user) { persist(); render() }
  } catch (e) { problem = e.message }
  finally { syncing = false; if (user) { status(); if (ok && S.queue.length) setTimeout(sync, 1000) } }
}
function change(o) { Object.assign(o, { by: user.id, at: Date.now() }); S.queue.push(o); S.tasks = apply(S.tasks, o); persist(); render(); sync() }

function render() {
  auth.hidden = true; $('#app').hidden = false;
  const n = names(), fa = $('#fa').value, fs = $('#fs').value;
  $('#fa').innerHTML = opts({ '': 'Todos os responsáveis', none: 'Sem responsável', ...n }, fa);
  $('#fs').innerHTML = opts({ '': 'Todos os status', ...ST }, fs);
  const q = $('#q').value.toLowerCase(), p = $('#fp').value, a = $('#fa').value, today = new Date().toLocaleDateString('sv');
  $('#board').innerHTML = Object.entries(ST).filter(([k]) => !fs || k === fs).map(([k, title]) => {
    const l = S.tasks.filter(t => t.status === k && (!p || t.priority === p) && (!a || (a === 'none' ? !t.assignee : t.assignee === a)) && `${t.title} ${t.description} ${t.notes}`.toLowerCase().includes(q));
    return `<section class="col"><h2>${title} (${l.length})</h2><div class="list" data-s="${k}">${l.map(t => `<button class="card ${esc(t.priority)}" data-id="${esc(t.id)}"><b>${esc(t.title)}</b><small>${esc(n[t.assignee] || 'Sem responsável')}, prioridade ${t.priority === 'media' ? 'média' : esc(t.priority)}</small>${t.due ? `<small class="${k !== 'done' && t.due < today ? 'late' : ''}">Prazo: ${esc(t.due.split('-').reverse().join('/'))}</small>` : ''}</button>`).join('')}</div></section>`;
  }).join('');
  document.querySelectorAll('.list').forEach(el => window.Sortable && Sortable.create(el, { group: 'k', sort: false, delay: 200, delayOnTouchOnly: true,
    onEnd: e => e.to !== e.from && change({ op: 'update', id: e.item.dataset.id, data: { status: e.to.dataset.s } }) }));
  status();
}
function modal(html) { dlg.innerHTML = html + '<div class="row"><button data-close>Fechar</button></div>'; dlg.open || dlg.showModal(); dlg.querySelector('[data-close]').onclick = () => dlg.close() }

function edit(t) {
  const v = t || { status: 'todo', priority: 'media' };
  const f = (name, label, type = 'text', extra = '') => `<label>${label}<input name="${name}" type="${type}" value="${esc(v[name])}" ${extra}></label>`;
  const area = (name, label) => `<label>${label}<textarea name="${name}" rows="3">${esc(v[name])}</textarea></label>`;
  const sel = (name, label, o) => `<label>${label}<select name="${name}">${opts(o, v[name])}</select></label>`;
  modal(`<form id="f">${f('title', 'Título', 'text', 'required maxlength="200"')}${area('description', 'Descrição')}${area('notes', 'Observações')}
  ${sel('status', 'Status', ST)}${sel('priority', 'Prioridade', { baixa: 'Baixa', media: 'Média', alta: 'Alta' })}${sel('assignee', 'Responsável', { '': 'Sem responsável', ...names() })}${f('due', 'Prazo', 'date')}
  ${area('links', 'Links (um por linha, começando com https://)')}<div id="ls" class="row"></div>
  ${f('phone', 'WhatsApp com DDI e DDD (ex.: 5547999999999)', 'tel')}${area('message', 'Mensagem')}
  <div class="row"><button type="button" id="wa">Abrir WhatsApp</button><button type="button" id="cm">Copiar mensagem</button><button type="button" id="cl">Copiar links</button></div>
  <div class="row"><button class="p">Salvar tarefa</button>${t ? '<button type="button" id="del">Excluir</button>' : ''}${t ? '<button type="button" id="hi">Ver histórico</button>' : ''}</div><div id="h"></div></form>`);
  const form = $('#f'), val = n => form.elements[n].value.trim();
  const links = () => val('links').split(/\s+/).filter(x => /^https?:\/\//i.test(x));
  const showLinks = () => $('#ls').innerHTML = links().map(u => `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(u.slice(0, 45))}</a>`).join('');
  showLinks(); form.elements.links.oninput = showLinks;
  const copy = x => navigator.clipboard.writeText(x).then(() => alert('Copiado'), () => alert('Não foi possível copiar'));
  $('#cm').onclick = () => copy(val('message')); $('#cl').onclick = () => copy(links().join('\n'));
  $('#wa').onclick = () => open(`https://wa.me/${val('phone').replace(/\D/g, '')}?text=${encodeURIComponent(val('message'))}`, '_blank', 'noopener');
  form.onsubmit = e => {
    e.preventDefault(); if (!val('title')) return;
    const data = {}; for (const n of ['title', 'description', 'notes', 'status', 'priority', 'assignee', 'due', 'links', 'phone', 'message']) {
      const x = val(n) || (n === 'assignee' || n === 'due' ? null : '');
      if (!t || x !== (t[n] ?? (n === 'assignee' || n === 'due' ? null : ''))) data[n] = x;
    }
    dlg.close();
    if (!t) change({ op: 'insert', data: { id: crypto.randomUUID(), created_by: user.id, ...data } });
    else if (Object.keys(data).length) change({ op: 'update', id: t.id, data });
  };
  if (!t) return;
  if ($('#del')) $('#del').onclick = () => { if (confirm('Excluir esta tarefa?')) { dlg.close(); change({ op: 'delete', id: t.id }) } };
  $('#hi').onclick = () => $('#h').innerHTML = (t.log || []).map(h => `<p>${new Date(h.at).toLocaleString('pt-BR')}: ${esc(h.by)} ${esc(h.action)}</p>`).join('') || 'Sem registros ainda.';
}
function team() {
  modal(`<h2>Equipe</h2>${S.members.map(m => `<div class="row"><span>${esc(m)}, ${S.tasks.filter(t => t.assignee === m && t.status !== 'done').length} em aberto</span><button data-see="${esc(m)}">Ver tarefas</button></div>`).join('')}<p><a href="https://github.com/${esc(cfg.repo)}/settings/access" target="_blank" rel="noopener">Adicionar ou remover pessoas no GitHub</a></p>`);
  dlg.querySelectorAll('[data-see]').forEach(b => b.onclick = () => { $('#fa').value = b.dataset.see; dlg.close(); render() });
}
function login() {
  $('#app').hidden = true; auth.hidden = false; dlg.close();
  auth.innerHTML = `<form id="lg"><h1>TaskFlow</h1><label>Repositório de dados (dono/nome)<input name="repo" required pattern="[^/\\s]+/[^/\\s]+" value="${esc(load('tf2:repo', ''))}"></label><label>Seu token do GitHub<input name="token" type="password" required autocomplete="off"></label><div class="row"><button class="p">Entrar</button></div></form>`;
  $('#lg').onsubmit = async e => {
    e.preventDefault(); const f = e.target.elements;
    cfg = { repo: f.repo.value.trim(), token: f.token.value.trim() };
    try {
      const u = await api('/user'), r = await api('/repos/' + cfg.repo);
      if (!r.private) throw new Error('Use um repositório PRIVADO para as tarefas.');
      if (!r.permissions?.push) throw new Error('Sua conta não pode gravar nesse repositório.');
      cfg.login = u.login; save('tf2:session', cfg); save('tf2:repo', cfg.repo); start();
    } catch (x) { alert(x.message) }
  };
}
function start() {
  user = { id: cfg.login };
  S = load(key(), { members: [cfg.login], tasks: [], queue: [] });
  render(); sync();
}
$('#new').onclick = () => edit();
$('#teamBtn').onclick = team;
$('#out').onclick = () => {
  if (S.queue.length && !confirm('Há alterações não enviadas. Elas ficam neste aparelho até você entrar de novo. Sair?')) return;
  localStorage.removeItem('tf2:session'); user = null; problem = ''; login();
};
$('#board').onclick = e => { const c = e.target.closest('.card'); if (c) edit(S.tasks.find(t => t.id === c.dataset.id)) };
['q', 'fa', 'fp', 'fs'].forEach(i => $('#' + i).oninput = render);
addEventListener('online', sync); addEventListener('offline', () => user && status());
addEventListener('focus', sync); setInterval(() => document.hidden || sync(), 20000);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
cfg = load('tf2:session'); cfg ? start() : login();
})();
