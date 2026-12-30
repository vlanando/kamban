(() => {
const $ = s => document.querySelector(s), auth = $('#auth'), dlg = $('#dlg');
const ST = { todo: 'A Fazer', doing: 'Em Andamento', done: 'Concluído' };
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d } catch { return d } };
const save = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const opts = (o, sel) => Object.entries(o).map(([v, t]) => `<option value="${esc(v)}"${v === (sel ?? '') ? ' selected' : ''}>${esc(t)}</option>`).join('');
const cfg = window.TASKFLOW;
if (!cfg.url.startsWith('http') || !window.supabase) { auth.hidden = false; auth.textContent = 'Configure o arquivo config.js (veja o README) e recarregue com internet.'; return }
const db = supabase.createClient(cfg.url, cfg.key);
let user, S, syncing = false, channel;
const key = () => 'tf:' + user.id;
const persist = () => save(key(), S);
const names = () => Object.fromEntries(S.members.map(m => [m.user_id, m.display_name]));
const me = () => S.members.find(m => m.user_id === user.id);
const run = async p => { const r = await p; if (r.error) throw r.error; return r.data };

function status() {
  const n = S.queue.length, f = S.failed.length;
  $('#net').textContent = (navigator.onLine ? 'Online' : 'Offline') + (n ? `, ${n} a enviar` : '') + (f ? `, ${f} recusada(s)` : '');
}
async function sync() {
  if (syncing || !user || !navigator.onLine) return status();
  syncing = true; const uid = user.id, s = S;
  let ok = false;
  try {
    // sem sessão válida, nada é enviado nem apagado do aparelho
    const { data: { session } } = await db.auth.getSession();
    if (session?.user.id !== uid) return;
    while (s.queue.length) {
      const o = s.queue[0], t = db.from('tasks');
      const r = await (o.op === 'insert' ? t.insert(o.data) : o.op === 'update' ? t.update(o.data).eq('id', o.id) : t.delete().eq('id', o.id));
      if (r.error && !(o.op === 'insert' && r.error.code === '23505')) {
        // Sem código Postgres ou sessão expirada: tenta de novo depois
        if (!r.error.code || r.status === 401 || r.status >= 500) throw r.error;
        s.failed.push({ ...o, error: r.error.message }); alert('O servidor recusou uma alteração: ' + r.error.message);
      }
      s.queue.shift(); save('tf:' + uid, s);
    }
    const m = await run(db.from('members').select('*'));
    const mine = m.find(x => x.user_id === uid && (!s.team || x.team_id === s.team.id)) || m.find(x => x.user_id === uid);
    if (!mine) { s.team = null; s.members = []; s.tasks = [] }
    else {
      s.team = await run(db.from('teams').select('*').eq('id', mine.team_id).single());
      s.members = m.filter(x => x.team_id === mine.team_id);
      const rows = [];
      for (let i = 0; ; i += 1000) { const p = await run(db.from('tasks').select('*').eq('team_id', mine.team_id).order('created_at').order('id').range(i, i + 999)); rows.push(...p); if (p.length < 1000) break }
      // reaplica o que ainda não foi enviado
      s.tasks = s.queue.reduce(apply, rows);
    }
    if (user?.id === uid) { persist(); s.team ? render() : onboarding() }
    ok = true;
  } catch (e) { console.warn(e) }
  finally { syncing = false; if (user) status(); if (ok && user && S.queue.length) setTimeout(sync, 50) }
}
function apply(list, o) {
  if (o.op === 'insert') return [...list.filter(t => t.id !== o.data.id), o.data];
  if (o.op === 'delete') return list.filter(t => t.id !== o.id);
  return list.map(t => t.id === o.id ? { ...t, ...o.data } : t);
}
function change(o) { S.queue.push(o); S.tasks = apply(S.tasks, o); persist(); render(); sync() }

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
  <div class="row"><button class="p">Salvar tarefa</button>${t && (me()?.role === 'admin' || t.created_by === user.id) ? '<button type="button" id="del">Excluir</button>' : ''}${t ? '<button type="button" id="hi">Ver histórico</button>' : ''}</div><div id="h"></div></form>`);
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
    if (!t) change({ op: 'insert', data: { id: crypto.randomUUID(), team_id: S.team.id, created_by: user.id, ...data } });
    else if (Object.keys(data).length) change({ op: 'update', id: t.id, data });
  };
  if (!t) return;
  if ($('#del')) $('#del').onclick = () => { if (confirm('Excluir esta tarefa?')) { dlg.close(); change({ op: 'delete', id: t.id }) } };
  $('#hi').onclick = async () => {
    const r = await db.from('history').select('*').eq('task_id', t.id).order('id', { ascending: false }).limit(30);
    $('#h').innerHTML = r.error ? 'Histórico disponível apenas online.' : r.data.map(h => `<p>${new Date(h.at).toLocaleString('pt-BR')}: ${esc(names()[h.user_id] || 'Ex-membro')} ${esc(h.action)}</p>`).join('') || 'Sem registros ainda.';
  };
}
async function team() {
  const admin = me()?.role === 'admin', n = S.tasks;
  modal(`<h2>${esc(S.team.name)}</h2>${S.members.map(m => `<div class="row"><span>${esc(m.display_name)} (${m.role === 'admin' ? 'administrador' : 'membro'}), ${n.filter(t => t.assignee === m.user_id && t.status !== 'done').length} em aberto</span><button data-see="${m.user_id}">Ver tarefas</button>${admin && m.user_id !== user.id ? `<button data-role="${m.user_id}">${m.role === 'admin' ? 'Tornar membro' : 'Tornar admin'}</button><button data-rm="${m.user_id}">Remover</button>` : ''}</div>`).join('')}<div id="inv"></div>`);
  dlg.querySelectorAll('[data-see]').forEach(b => b.onclick = () => { $('#fa').value = b.dataset.see; dlg.close(); render() });
  const rpc = async (fn, args) => { try { await run(db.rpc(fn, args)); await sync(); team() } catch (e) { alert(e.message) } };
  dlg.querySelectorAll('[data-role]').forEach(b => b.onclick = () => rpc('set_role', { t: S.team.id, u: b.dataset.role, r: S.members.find(m => m.user_id === b.dataset.role).role === 'admin' ? 'member' : 'admin' }));
  dlg.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => confirm('Remover este membro?') && rpc('remove_member', { t: S.team.id, u: b.dataset.rm }));
  if (admin) { const r = await db.from('invites').select('code').eq('team_id', S.team.id).single(); if (r.data && $('#inv')) $('#inv').innerHTML = `<p>Para cadastrar alguém, envie o endereço do app e este código de convite:<br><b>${esc(r.data.code)}</b></p>` }
}
function onboarding() {
  $('#app').hidden = true; auth.hidden = false;
  if ($('#ob')) return;
  auth.innerHTML = `<form id="ob"><h1>Sua equipe</h1><label>Seu nome<input name="me" required maxlength="60"></label><label>Nome da nova equipe<input name="team" maxlength="60"></label><label>Ou código de convite<input name="code"></label><div class="row"><button class="p">Continuar</button></div></form>`;
  $('#ob').onsubmit = async e => {
    e.preventDefault(); const f = e.target.elements;
    try {
      if (f.code.value.trim()) await run(db.rpc('join_team', { c: f.code.value.trim(), n: f.me.value }));
      else await run(db.rpc('create_team', { t: f.team.value, n: f.me.value }));
      sync();
    } catch (x) { alert(x.message) }
  };
}
function login() {
  $('#app').hidden = true; auth.hidden = false; dlg.close();
  auth.innerHTML = `<form id="lg"><h1>TaskFlow</h1><label>E-mail<input name="email" type="email" required></label><label>Senha (mínimo 8 caracteres)<input name="password" type="password" minlength="8" required></label><div class="row"><button class="p" value="in">Entrar</button><button value="up">Criar conta</button></div></form>`;
  $('#lg').onsubmit = async e => {
    e.preventDefault(); const c = Object.fromEntries(new FormData(e.target));
    const up = e.submitter?.value === 'up';
    const r = up ? await db.auth.signUp({ ...c, options: { emailRedirectTo: location.href.split('#')[0] } }) : await db.auth.signInWithPassword(c);
    if (r.error) alert(r.error.message); else if (up && !r.data.session) alert('Confirme seu e-mail e depois entre.');
  };
}
function start(u) {
  if (user?.id === u.id) return;
  user = u; save('tf:last', { id: u.id });
  S = load(key(), { team: null, members: [], tasks: [], queue: [], failed: [] });
  S.team ? render() : (auth.hidden = false, auth.textContent = navigator.onLine ? 'Carregando...' : 'Conecte-se à internet no primeiro acesso.');
  sync();
  channel = db.channel('tf').on('postgres_changes', { event: '*', schema: 'public' }, () => { clearTimeout(start.t); start.t = setTimeout(sync, 400) }).subscribe();
}
db.auth.onAuthStateChange((ev, s) => setTimeout(() => {
  if (s) start(s.user);
  else if (!navigator.onLine && load('tf:last')) start(load('tf:last'));
  else { user = null; channel && db.removeChannel(channel); channel = null; login() }
}));
$('#new').onclick = () => edit();
$('#teamBtn').onclick = team;
$('#out').onclick = async () => {
  if (S.queue.length && !confirm('Há alterações não enviadas. Elas ficam neste aparelho até você entrar de novo. Sair?')) return;
  localStorage.removeItem('tf:last'); await db.auth.signOut({ scope: 'local' });
};
$('#board').onclick = e => { const c = e.target.closest('.card'); if (c) edit(S.tasks.find(t => t.id === c.dataset.id)) };
['q', 'fa', 'fp', 'fs'].forEach(i => $('#' + i).oninput = render);
addEventListener('online', sync); addEventListener('offline', () => user && status());
addEventListener('focus', sync); setInterval(sync, 30000);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
})();
