/* =====================================================================
   Nouvelle-Aube — studio de gestion du bot
   Un seul site, tes 4 Discord : chaque serveur a sa propre identité,
   sa propre ambiance et sa propre config.
   - En ligne (config.js rempli) : connecté à Supabase, pilote le vrai bot.
   - Sinon : mode démo avec des serveurs d'exemple, rien n'est envoyé.
   ===================================================================== */
{
const C = window.NA_CONFIG || {};
const LIVE = !!(C.SUPABASE_URL && !String(C.SUPABASE_URL).includes('xxxx') && window.supabase);
const sb = LIVE ? window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_ANON_KEY) : null;
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch {} },
};

const S = {
  session: null, guilds: [], gid: store.get('na_gid'), guild: null,
  config: null, saved: '', tab: 'overview', tickets: [], admins: [],
  open: new Set(), accents: {}, animated: null,
};

// [clé, titre, icône, sous-titre de la page]
const TABS = [
  ['overview', 'Aperçu', 'accueil', ''],
  ['identity', 'Identité du bot', 'bot', 'Nom, photo, bannière et bio du bot sur ce serveur.'],
  ['studio', 'Studio', 'studio', 'Le nom, la couleur et la salutation du site pour ce serveur.'],
  ['welcome', 'Arrivées & départs', 'porte', 'Ce que le bot envoie quand un membre arrive ou part.'],
  ['logs', 'Logs', 'logs', 'Tout ce qui se passe sur le serveur, rangé par salon.'],
  ['tickets', 'Tickets', 'ticket', 'Panneau, types de demandes et historique.'],
  ['roles', 'Rôles', 'roles', 'Panneaux où les membres prennent leurs rôles eux-mêmes.'],
  ['embeds', 'Annonces', 'annonce', 'Règlement, infos et annonces, publiés et modifiables d’ici.'],
  ['access', 'Accès au site', 'cle', 'Qui peut gérer ce serveur sur le site.'],
];
const ICO = {
  accueil: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  bot: '<rect x="4" y="8" width="16" height="12" rx="3"/><path d="M12 4v4M9 14h.01M15 14h.01"/>',
  studio: '<circle cx="12" cy="12" r="9"/><circle cx="8" cy="10" r="1.2"/><circle cx="12" cy="7.5" r="1.2"/><circle cx="16" cy="10" r="1.2"/><path d="M12 21a3 3 0 0 1 0-6h1.5"/>',
  porte: '<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><path d="m10 17 5-5-5-5"/><path d="M15 12H3"/>',
  logs: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  ticket: '<path d="M3 8a2 2 0 0 0 0 4v0a2 2 0 0 1 0 4v2a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1v-2a2 2 0 0 1 0-4 2 2 0 0 1 0-4V6a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1z"/><path d="M14 5v14" stroke-dasharray="2 2"/>',
  roles: '<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.2"/>',
  annonce: '<path d="M3 11v2a1 1 0 0 0 1 1h3l5 4V6L7 10H4a1 1 0 0 0-1 1z"/><path d="M16 8a5 5 0 0 1 0 8M19 5a9 9 0 0 1 0 14"/>',
  cle: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>',
  sortie: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
};
const ico = (k) => { const w = document.createElement('span'); w.style.display = 'contents'; w.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICO[k] || ''}</svg>`; return w.firstChild; };

/* ---------------------------------------------------------------------
   Couleur propre à chaque serveur, dans le thème de la compta
   --------------------------------------------------------------------- */
const AMB = {
  vert:   { name: 'Vert compta', accent: '#2fd47a' },
  or:     { name: 'Or',          accent: '#d9b54a' },
  ambre:  { name: 'Ambre',       accent: '#f0a024' },
  cyan:   { name: 'Cyan',        accent: '#4de8ff' },
  bleu:   { name: 'Bleu',        accent: '#5aa7ff' },
  corail: { name: 'Corail',      accent: '#f0605a' },
  lilas:  { name: 'Lilas',       accent: '#b89cff' },
  glace:  { name: 'Glace',       accent: '#cfe4f0' },
};
function applyAmbiance() {
  document.documentElement.style.setProperty('--accent', signature());
}

/* ---------------------------------------------------------------------
   Config par défaut (même structure que bot/src/defaults.js)
   --------------------------------------------------------------------- */
const emptyEmbed = () => ({ enabled: true, title: '', description: '', color: '#2f6b4f', image: '', thumbnail: '', footer: '', author: '', fields: [] });
const emptyCard = (blocks = []) => ({ accent: '', spoiler: false, blocks });
const defaults = () => ({
  dashboard_roles: [],
  identity: { nickname: '', avatar_url: '', banner_url: '', bio: '', accent: '#2fd47a', ambiance: 'vert' },
  studio: { name: '', logo_url: '', greeting: '' },
  welcome: {
    enabled: false, channel_id: '', format: 'card',
    card: emptyCard([
      { type: 'banner', style: 'grille', tag: 'Nouvelle arrivée', title: 'Bienvenue {username}', subtitle: '{memberCount}e membre de {server}', use_avatar: true, accent2: '' },
      { type: 'text', content: 'Salut {user} ! Une nouvelle aube commence pour toi.' },
      { type: 'separator', divider: true, spacing: 'small' },
      { type: 'text', content: '-# Lis le règlement avant tout · Bon RP' },
    ]),
    content: 'Bienvenue {user} !',
    embed: { ...emptyEmbed(), title: 'Bienvenue sur {server}', description: 'Bonjour {user}, tu es notre {memberCount}e membre. Bonne aube à toi !', thumbnail: '{avatar}' },
    autoroles: [], dm: { enabled: false, content: '' },
  },
  goodbye: {
    enabled: false, channel_id: '', format: 'embed',
    card: emptyCard([{ type: 'text', content: '### {username} a quitté {server}\n-# Nous sommes maintenant {memberCount}.' }]),
    content: '',
    embed: { ...emptyEmbed(), title: 'Au revoir', description: '**{username}** a quitté {server}. Nous sommes maintenant {memberCount}.', color: '#6b4a2f' },
  },
  logs: {
    enabled: false,
    channels: { messages: '', members: '', roles: '', channels: '', voice: '', moderation: '', tickets: '' },
    events: { message_delete: true, message_edit: true, member_join: true, member_leave: true, member_roles: true, member_nickname: true, channel_create: true, channel_delete: true, role_create: true, role_delete: true, voice: true, ban: true },
    ignored_channels: [],
  },
  tickets: {
    enabled: false, category_id: '', staff_roles: [], max_per_user: 1, name_format: 'ticket-{username}',
    open_message: 'Bonjour {user}, un membre du staff va te répondre. Explique ta demande ici.',
    panel: {
      channel_id: '', message_id: '', style: 'buttons', format: 'embed',
      card: emptyCard([
        { type: 'text', content: "## Besoin d'aide ?\nChoisis le type de demande ci-dessous, un membre du staff te répond rapidement." },
        { type: 'separator', divider: true, spacing: 'small' },
      ]),
      embed: { ...emptyEmbed(), title: 'Support', description: 'Clique sur un bouton ci-dessous pour ouvrir un ticket.' },
    },
    types: [{ id: 'general', label: 'Question', emoji: '❓', description: 'Une question générale', category_id: '', staff_roles: [] }],
  },
  role_panels: [],
  embeds: [],
});
function merge(base, saved) {
  if (Array.isArray(base)) return Array.isArray(saved) ? saved : base;
  if (base && typeof base === 'object') {
    const out = { ...base };
    if (saved && typeof saved === 'object' && !Array.isArray(saved)) for (const k of Object.keys(saved)) out[k] = k in base ? merge(base[k], saved[k]) : saved[k];
    return out;
  }
  return saved === undefined || saved === null ? base : saved;
}
const uid = () => Math.random().toString(36).slice(2, 10);

/* ---------------------------------------------------------------------
   Données : Supabase (en ligne) ou démo
   --------------------------------------------------------------------- */
const liveApi = {
  async session() { return (await sb.auth.getSession()).data.session; },
  onAuth(fn) { sb.auth.onAuthStateChange((_e, s) => fn(s)); },
  async login() {
    const { error } = await sb.auth.signInWithOAuth({ provider: 'discord', options: { redirectTo: location.origin + location.pathname, scopes: 'identify' } });
    if (error) toast(error.message, true);
  },
  async logout() { await sb.auth.signOut(); },
  async guilds() {
    const { data, error } = await sb.from('guilds').select('*').order('name');
    if (error) toast(error.message, true);
    return data || [];
  },
  async guildData(gid) {
    const [{ data: cfg }, { data: tickets }, { data: admins }] = await Promise.all([
      sb.from('guild_configs').select('config').eq('guild_id', gid).maybeSingle(),
      sb.from('tickets').select('*').eq('guild_id', gid).order('opened_at', { ascending: false }).limit(50),
      sb.from('guild_admins').select('*').eq('guild_id', gid).order('username'),
    ]);
    return { config: cfg?.config || {}, tickets: tickets || [], admins: admins || [] };
  },
  async save(gid, config) {
    const { error } = await sb.from('guild_configs').upsert({ guild_id: gid, config, updated_at: new Date().toISOString(), updated_by: me().id });
    return error ? error.message : null;
  },
  async action(gid, type, payload) {
    const { data, error } = await sb.from('bot_actions').insert({ guild_id: gid, type, payload: payload || {} }).select('id').single();
    if (error) return { status: 'error', error: error.message };
    for (let i = 0; i < 25; i++) {
      await new Promise((r) => setTimeout(r, 1200));
      const { data: a } = await sb.from('bot_actions').select('status, error, result').eq('id', data.id).single();
      if (a && (a.status === 'done' || a.status === 'error')) return a;
    }
    return { status: 'error', error: 'Le bot ne répond pas. Est-il bien allumé ?' };
  },
};

// Démo : 4 serveurs d'exemple, gardés dans ce navigateur
const DEMO_KEY = 'na_demo_v4';
function demoSeed() {
  const ch = (id, name, type, parent_id) => ({ id, name, type, parent_id });
  const channels = [
    ch('cat1', 'Accueil', 4), ch('c1', 'arrivées', 0, 'cat1'), ch('c2', 'règlement', 0, 'cat1'), ch('c3', 'annonces', 5, 'cat1'), ch('c4', 'choisis-tes-rôles', 0, 'cat1'),
    ch('cat2', 'Support', 4), ch('c5', 'ouvrir-un-ticket', 0, 'cat2'),
    ch('cat3', 'Tickets', 4),
    ch('cat4', 'Staff', 4), ch('c6', 'logs-messages', 0, 'cat4'), ch('c7', 'logs-membres', 0, 'cat4'), ch('c8', 'logs-tickets', 0, 'cat4'), ch('c9', 'logs-modération', 0, 'cat4'),
    ch('v1', 'Hall vocal', 2, 'cat1'),
  ];
  const roles = [
    { id: 'r1', name: 'Fondateur', color: '#e3b866' }, { id: 'r2', name: 'Staff', color: '#8fd3c8' }, { id: 'r3', name: 'Modérateur', color: '#f0894a' },
    { id: 'r4', name: 'Citoyen', color: '#6fc08c' }, { id: 'r5', name: 'Nouveau', color: '#99aab5' },
    { id: 'r6', name: 'Notif annonces', color: '#c9a0dc' }, { id: 'r7', name: 'Notif events', color: '#e07a68' },
  ];
  const mk = (guild_id, name, member_count, idt, studio) => {
    const cfg = merge(defaults(), { identity: idt, studio });
    return { guild: { guild_id, name, icon: null, member_count, bot_online: true, channels, roles }, config: cfg };
  };
  const g = [
    mk('d1', 'Nouvelle-Aube · Ville', 412, { nickname: 'Nouvelle-Aube', accent: '#2fd47a', ambiance: 'vert', bio: 'Le bot de la ville. Une nouvelle aube pour chaque citoyen.' }, { name: 'Nouvelle-Aube' }),
    mk('d2', 'Nouvelle-Aube · Staff', 38, { nickname: 'Veilleur', accent: '#4de8ff', ambiance: 'cyan', bio: 'Garde un œil sur tout, toujours.' }, { name: 'Staff', greeting: 'Bon service' }),
    mk('d3', 'Nouvelle-Aube · Entreprises', 129, { nickname: 'Comptoir', accent: '#f0a024', ambiance: 'ambre', bio: 'Les affaires de la ville passent par ici.' }, { name: 'Entreprises' }),
    mk('d4', 'Nouvelle-Aube · Gouvernement', 54, { nickname: 'Le Sceau', accent: '#d9b54a', ambiance: 'or', bio: 'Service officiel du gouvernement de Nouvelle-Aube.' }, { name: 'Gouvernement' }),
  ];
  const w = g[0].config;
  w.welcome.enabled = true; w.welcome.channel_id = 'c1'; w.welcome.autoroles = ['r5'];
  w.logs.enabled = true; Object.assign(w.logs.channels, { messages: 'c6', members: 'c7', roles: 'c7', tickets: 'c8', moderation: 'c9' });
  w.tickets.enabled = true; w.tickets.category_id = 'cat3'; w.tickets.staff_roles = ['r2']; w.tickets.panel.channel_id = 'c5'; w.tickets.panel.format = 'card';
  w.tickets.types = [
    { id: 'q', label: 'Question', emoji: '❓', description: 'Une question générale', category_id: '', staff_roles: [] },
    { id: 'p', label: 'Plainte', emoji: '⚖️', description: 'Signaler un joueur', category_id: '', staff_roles: ['r3'] },
    { id: 'e', label: 'Entreprise', emoji: '🏢', description: 'Créer ou gérer une entreprise', category_id: '', staff_roles: [] },
  ];
  w.role_panels = [{ id: 'rp1', name: 'Notifications', channel_id: 'c4', message_id: 'm1', style: 'buttons', unique: false, placeholder: 'Choisis tes rôles…', format: 'card',
    card: emptyCard([{ type: 'text', content: '## Tes notifications\nChoisis ce que tu veux recevoir. Re-clique pour retirer.' }, { type: 'separator', divider: true, spacing: 'small' }]),
    embed: { ...emptyEmbed(), title: 'Notifications', description: 'Clique pour prendre ou retirer un rôle.' },
    roles: [{ role_id: 'r6', label: 'Annonces', emoji: '📣', button_style: 'secondary' }, { role_id: 'r7', label: 'Events', emoji: '🎉', button_style: 'secondary' }] }];
  w.embeds = [{ id: 'e1', name: 'Règlement', channel_id: 'c2', message_id: '', content: '', format: 'card', wide: true,
    card: emptyCard([
      { type: 'banner', style: 'holo', tag: 'Document officiel', title: 'Règlement de la ville', subtitle: 'Nouvelle-Aube · version 2.0', use_avatar: false, accent2: '' },
      { type: 'text', content: '## Les bases\n**1.** Respect de tous, en jeu comme hors jeu.\n**2.** Pas de métagaming ni de powergaming.\n**3.** Le staff a toujours le dernier mot.' },
      { type: 'terminal', title: 'sanctions', color: 'jaune', prompt: true, content: '1re fois : avertissement\n2e fois : exclusion 24 h\n3e fois : ban définitif' },
      { type: 'separator', divider: true, spacing: 'small' },
      { type: 'buttons', buttons: [{ label: 'Lire la version complète', url: 'https://', emoji: '📜' }, { label: 'Poser une question', url: 'https://', emoji: '🎫' }] },
      { type: 'text', content: '-# En restant sur le serveur, tu acceptes ce règlement.' },
    ]), embed: { ...emptyEmbed(), title: 'Règlement', description: '1. Respect de tous.' } }];
  const now = Date.now();
  const tickets = [
    { id: 41, username: 'Lina Moreau', type_label: 'Entreprise', status: 'open', opened_at: new Date(now - 36e5).toISOString() },
    { id: 40, username: 'Sam Dubois', type_label: 'Plainte', status: 'open', opened_at: new Date(now - 5 * 36e5).toISOString() },
    { id: 39, username: 'Jade Leclerc', type_label: 'Question', status: 'closed', opened_at: new Date(now - 26 * 36e5).toISOString(),
      transcript: '[26/11 18:02] jade : Bonjour, comment je rejoins la police ?\n[26/11 18:05] staff-noah : Salut ! Il faut passer la WL puis postuler dans #recrutement.\n[26/11 18:06] jade : Merci beaucoup !' },
  ];
  return { guilds: g.map((x) => x.guild), configs: Object.fromEntries(g.map((x) => [x.guild.guild_id, x.config])),
    tickets: { d1: tickets }, admins: [{ username: 'Alex' }, { username: 'Noah' }, { username: 'Inès' }] };
}
let DEMO = null;
function demoDb() {
  if (DEMO) return DEMO;
  try { DEMO = JSON.parse(store.get(DEMO_KEY)); } catch {}
  if (!DEMO || !DEMO.guilds) DEMO = demoSeed();
  return DEMO;
}
const demoApi = {
  async session() { return { user: { user_metadata: { provider_id: 'demo', full_name: 'Alex' } } }; },
  onAuth() {},
  async login() {},
  async logout() { store.set(DEMO_KEY, ''); DEMO = null; toast('Démo remise à zéro.'); await start(); },
  async guilds() { return demoDb().guilds; },
  async guildData(gid) {
    const d = demoDb();
    return { config: structuredClone(d.configs[gid] || {}), tickets: d.tickets[gid] || [], admins: d.admins };
  },
  async save(gid, config) {
    const d = demoDb(); d.configs[gid] = structuredClone(config); store.set(DEMO_KEY, JSON.stringify(d)); return null;
  },
  async action(gid, type, payload) {
    await new Promise((r) => setTimeout(r, 700));
    const d = demoDb(); const c = d.configs[gid];
    const fail = (e) => ({ status: 'error', error: e });
    const set = (o) => { const was = !!o.message_id; if (!was) o.message_id = 'demo' + uid(); store.set(DEMO_KEY, JSON.stringify(d)); return { status: 'done', result: { edited: was } }; };
    if (type === 'publish_embed') { const e = c.embeds.find((x) => x.id === payload.id); if (!e) return fail('Embed introuvable'); if (!e.channel_id) return fail('Choisis un salon pour cette annonce'); return set(e); }
    if (type === 'publish_role_panel') { const p = c.role_panels.find((x) => x.id === payload.id); if (!p?.channel_id) return fail('Choisis un salon pour ce panneau'); if (!p.roles.some((r) => r.role_id)) return fail('Ajoute au moins un rôle valide au panneau'); return set(p); }
    if (type === 'publish_ticket_panel') { if (!c.tickets.panel.channel_id) return fail('Choisis un salon pour le panneau de tickets'); return set(c.tickets.panel); }
    if (type === 'test_welcome' && !c.welcome.channel_id) return fail("Aucun salon d'accueil valide choisi");
    if (type === 'test_goodbye' && !c.goodbye.channel_id) return fail('Aucun salon de départ valide choisi');
    return { status: 'done', result: { ok: true } };
  },
};
const API = LIVE ? liveApi : demoApi;

/* ---------------------------------------------------------------------
   Petits outils DOM
   --------------------------------------------------------------------- */
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'value') el.value = v;
    else if (k === 'checked') el.checked = !!v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid == null || kid === false) continue;
    el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
  return el;
}
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function toast(msg, error = false) {
  const t = h('div', { class: 'toast' + (error ? ' error' : ''), role: 'status' }, msg);
  document.getElementById('toasts').append(t);
  setTimeout(() => t.remove(), error ? 7000 : 3500);
}

// Remplace confirm() (bloqué dans certains navigateurs intégrés)
function ask(title, text, okLabel = 'Confirmer') {
  return new Promise((resolve) => {
    const close = (v) => { back.remove(); resolve(v); };
    const back = h('div', { class: 'modal-back', onclick: (e) => e.target === back && close(false) },
      h('div', { class: 'modal small' },
        h('header', {}, h('h3', {}, title)),
        h('p', { style: 'padding:0 20px;color:var(--ink-2)' }, text),
        h('div', { class: 'row end', style: 'padding:6px 20px 18px' },
          h('button', { class: 'btn ghost', onclick: () => close(false) }, 'Annuler'),
          h('button', { class: 'btn primary', onclick: () => close(true) }, okLabel))));
    document.body.append(back);
  });
}

const isDirty = () => S.config && JSON.stringify(S.config) !== S.saved;
function touch() {
  const bar = document.querySelector('.savebar');
  if (bar) bar.classList.toggle('show', !!isDirty());
}

/* ---------------------------------------------------------------------
   Champs liés à la config (modifient l'objet directement)
   --------------------------------------------------------------------- */
function field(label, input, hint) {
  return h('div', { class: 'field' }, label ? h('label', {}, label) : null, input, hint ? h('div', { class: 'hint' }, hint) : null);
}
function textIn(obj, key, { placeholder = '', multiline = false, rows, onInput, max } = {}) {
  const el = h(multiline ? 'textarea' : 'input', { type: 'text', placeholder, rows, maxlength: max });
  el.value = obj[key] ?? '';
  el.addEventListener('input', () => { obj[key] = el.value; onInput && onInput(); touch(); });
  return el;
}
function numIn(obj, key, { min = 0, max = 99 } = {}) {
  const el = h('input', { type: 'number', min, max });
  el.value = obj[key] ?? 0;
  el.addEventListener('input', () => { obj[key] = Number(el.value) || 0; touch(); });
  return el;
}
function toggleIn(obj, key, onChange, label) {
  const input = h('input', { type: 'checkbox', checked: !!obj[key], 'aria-label': label || key });
  input.addEventListener('change', () => { obj[key] = input.checked; onChange && onChange(); touch(); });
  return h('label', { class: 'toggle' }, input, h('span'));
}
function checkLine(obj, key, label, onChange) {
  return h('div', { class: 'check-line' }, toggleIn(obj, key, onChange, label), label);
}
function colorIn(obj, key, onInput, fallback) {
  const val = () => obj[key] || fallback || '#2f6b4f';
  const picker = h('input', { type: 'color', value: val(), 'aria-label': 'Couleur' });
  const text = h('input', { type: 'text', value: obj[key] || '', placeholder: fallback ? 'signature' : '#2f6b4f', style: 'max-width:120px' });
  picker.addEventListener('input', () => { obj[key] = picker.value; text.value = picker.value; onInput && onInput(); touch(); });
  text.addEventListener('input', () => {
    if (/^#[0-9a-f]{6}$/i.test(text.value)) { obj[key] = text.value; picker.value = text.value; onInput && onInput(); touch(); }
    else if (!text.value && fallback) { obj[key] = ''; picker.value = fallback; onInput && onInput(); touch(); }
  });
  return h('div', { class: 'color-row' }, picker, text,
    fallback ? h('button', { class: 'btn small ghost', title: 'Utiliser la couleur signature du serveur', onclick: () => { obj[key] = ''; text.value = ''; picker.value = fallback; onInput && onInput(); touch(); } }, '↺ signature') : null);
}
function selectIn(obj, key, options, onChange) {
  const el = h('select', {}, options.map(([v, l]) => h('option', { value: v }, l)));
  el.value = obj[key] ?? '';
  el.addEventListener('change', () => { obj[key] = el.value; onChange && onChange(); touch(); });
  return el;
}

const chans = () => S.guild?.channels || [];
const roles = () => (S.guild?.roles || []).filter((r) => !r.managed);
const TEXT = [0, 5];
const chanName = (id) => chans().find((c) => c.id === id)?.name;
const roleOf = (id) => (S.guild?.roles || []).find((r) => r.id === id);
function signature() { return S.config?.identity?.accent || (AMB[S.config?.identity?.ambiance] || AMB.vert).accent; }

function channelOptions(kinds = TEXT) {
  const opts = [h('option', { value: '' }, '— Aucun —')];
  const list = chans();
  const cats = list.filter((c) => c.type === 4);
  if (kinds.includes(4)) { cats.forEach((c) => opts.push(h('option', { value: c.id }, c.name))); return opts; }
  const prefix = (c) => (c.type === 2 ? '🔊 ' : '# ');
  list.filter((c) => !c.parent_id && kinds.includes(c.type)).forEach((c) => opts.push(h('option', { value: c.id }, prefix(c) + c.name)));
  for (const cat of cats) {
    const kids = list.filter((c) => c.parent_id === cat.id && kinds.includes(c.type));
    if (kids.length) opts.push(h('optgroup', { label: cat.name.toUpperCase() }, kids.map((c) => h('option', { value: c.id }, prefix(c) + c.name))));
  }
  return opts;
}
function channelIn(obj, key, kinds = TEXT, onChange) {
  const el = h('select', {}, channelOptions(kinds));
  el.value = obj[key] || '';
  if (obj[key] && el.value !== obj[key]) { el.append(h('option', { value: obj[key] }, '⚠️ salon supprimé')); el.value = obj[key]; }
  el.addEventListener('change', () => { obj[key] = el.value; onChange && onChange(); touch(); });
  return el;
}
function multiIn(obj, key, kind = 'role') {
  const wrap = h('div', { class: 'grid', style: 'gap:8px' });
  const draw = () => {
    wrap.innerHTML = '';
    const list = obj[key] || (obj[key] = []);
    const chips = h('div', { class: 'chips' }, list.length ? list.map((id) => {
      const r = kind === 'role' ? roleOf(id) : null;
      const label = kind === 'role' ? (r ? r.name : 'rôle supprimé') : '#' + (chanName(id) || 'salon supprimé');
      return h('span', { class: 'chip' },
        kind === 'role' ? h('i', { style: `background:${r && r.color !== '#000000' ? r.color : '#99aab5'}` }) : null, label,
        h('button', { title: 'Retirer', 'aria-label': 'Retirer ' + label, onclick: () => { obj[key] = list.filter((x) => x !== id); touch(); draw(); } }, '×'));
    }) : h('span', { class: 'empty' }, 'Aucun'));
    const options = kind === 'role' ? roles().filter((r) => !list.includes(r.id)).map((r) => h('option', { value: r.id }, r.name)) : channelOptions(TEXT).slice(1);
    const add = h('select', {}, h('option', { value: '' }, kind === 'role' ? '+ Ajouter un rôle…' : '+ Ajouter un salon…'), options);
    add.addEventListener('change', () => { if (add.value && !list.includes(add.value)) { list.push(add.value); touch(); draw(); } });
    wrap.append(chips, add);
  };
  draw();
  return wrap;
}

/* ---------------------------------------------------------------------
   Aperçu façon Discord (embed classique ET carte Components V2)
   --------------------------------------------------------------------- */
function me() {
  const m = S.session?.user?.user_metadata || {};
  return { id: m.provider_id || m.sub, name: m.custom_claims?.global_name || m.full_name || m.name || 'toi', avatar: m.avatar_url || '' };
}
function previewVars() {
  const u = me();
  return { '{username}': u.name, '{tag}': u.name, '{userid}': u.id || '', '{avatar}': u.avatar,
    '{server}': S.guild?.name || 'Serveur', '{memberCount}': String(S.guild?.member_count || 0), '{servericon}': S.guild?.icon || '', '{type}': 'Question' };
}
const fillPlain = (s) => { let o = String(s || ''); for (const [k, v] of Object.entries(previewVars())) o = o.split(k).join(v); return o.split('{user}').join('@' + me().name); };
function mdInline(s) {
  let o = esc(s);
  o = o.split('{user}').join(`<span class="dc-mention">@${esc(me().name)}</span>`);
  for (const [k, v] of Object.entries(previewVars())) o = o.split(k).join(esc(v));
  return o.replace(/&lt;@&amp;(\d+|\w+)&gt;/g, (_, id) => `<span class="dc-mention">@${esc(roleOf(id)?.name || 'rôle')}</span>`)
    .replace(/&lt;#(\w+)&gt;/g, (_, id) => `<span class="dc-mention">#${esc(chanName(id) || 'salon')}</span>`)
    .replace(/&lt;@!?(\d+)&gt;/g, '<span class="dc-mention">@membre</span>')
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/__(.+?)__/g, '<u>$1</u>')
    .replace(/\*(.+?)\*/g, '<i>$1</i>').replace(/~~(.+?)~~/g, '<s>$1</s>').replace(/`(.+?)`/g, '<code>$1</code>');
}
// Markdown de bloc : # titres, -# petit texte, > citations, - listes
function md(s) {
  return String(s || '').split('\n').map((line) => {
    let m;
    if ((m = line.match(/^(#{1,3}) (.*)/))) return `<div class="md-h${m[1].length}">${mdInline(m[2])}</div>`;
    if ((m = line.match(/^-# (.*)/))) return `<div class="md-sub">${mdInline(m[1])}</div>`;
    if ((m = line.match(/^> (.*)/))) return `<div class="md-quote">${mdInline(m[1])}</div>`;
    if ((m = line.match(/^[-*] (.*)/))) return `<div class="md-li">${mdInline(m[1])}</div>`;
    return `<div>${mdInline(line) || '&nbsp;'}</div>`;
  }).join('');
}
const initials = (n) => (n || 'Nouvelle Aube').split(/[\s-]+/).filter(Boolean).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
const okUrl = (u) => /^https?:\/\//i.test(u || '');
// Image avec repli joli si l'URL est vide ou bloquée
function pic(url, cls, label) {
  const ph = () => h('div', { class: cls + ' ph', 'aria-label': label || 'image' }, h('span', {}, label || 'image'));
  if (!okUrl(url)) return ph();
  const img = h('img', { class: cls, src: url, alt: label || '' });
  img.addEventListener('error', () => img.replaceWith(ph()));
  return img;
}

const ANSI_CSS = { gris: '#8d9199', rouge: '#f2545b', vert: '#5fd38d', jaune: '#e8c34a', bleu: '#5aa7ff', rose: '#ff6ad5', cyan: '#4de8ff', blanc: '#f2f3f5' };
function bannerCanvas(b, acc) {
  const cv = h('canvas', { class: 'cv-banner', width: 1200, height: 400, 'aria-label': 'Bannière générée' });
  const drawIt = () => {
    if (!window.NABanner) return;
    const st = S.config.studio || {};
    window.NABanner.draw(cv.getContext('2d'), {
      style: b.style, accent: acc, accent2: b.accent2 || '#8fd3c8', bg: b.bg || '#0b1410',
      title: fillPlain(b.title), subtitle: fillPlain(b.subtitle), tag: fillPlain(b.tag),
      initials: b.use_avatar ? initials(me().name) : initials(S.guild?.name), font: 'Orbitron, "Segoe UI", sans-serif',
    });
  };
  drawIt();
  if (document.fonts && document.fonts.status !== 'loaded') document.fonts.ready.then(drawIt);
  return cv;
}
function cardPreview(card, components) {
  const acc = card.accent || signature();
  const blocks = (card.blocks || []).map((b) => {
    if (b.type === 'text') return h('div', { class: 'cv-text', html: md(b.content) });
    if (b.type === 'section') return h('div', { class: 'cv-section' }, h('div', { class: 'cv-text', html: md(b.content) }),
      b.accessory === 'button'
        ? h('span', { class: 'dc-btn link' }, `${b.button?.emoji || ''} ${b.button?.label || 'Bouton'}`, h('i', { class: 'ext' }, '↗'))
        : pic(fillPlain(b.thumbnail), 'cv-thumb', b.thumbnail === '{avatar}' ? 'avatar' : 'miniature'));
    if (b.type === 'separator') return h('div', { class: 'cv-sep' + (b.spacing === 'large' ? ' lg' : '') + (b.divider === false ? ' blank' : '') });
    if (b.type === 'gallery') {
      const imgs = (b.images || []).filter(Boolean).slice(0, 10);
      const n = Math.max(imgs.length, 1);
      return h('div', { class: 'cv-gallery n' + Math.min(n, 3) }, (imgs.length ? imgs : ['']).map((u, i) => pic(fillPlain(u), 'cv-gimg', 'image ' + (i + 1))));
    }
    if (b.type === 'banner') return bannerCanvas(b, acc);
    if (b.type === 'terminal') return h('div', { class: 'cv-term' },
      b.title ? h('div', { class: 'term-title' }, '// ' + fillPlain(b.title)) : null,
      String(b.content || '').split('\n').map((l) => h('div', { style: `color:${ANSI_CSS[b.color] || ANSI_CSS.cyan}` }, (b.prompt ? '› ' : '') + fillPlain(l))));
    if (b.type === 'progress') return h('div', { class: 'cv-text' }, (b.items || []).filter((it) => it.label).map((it) => {
      const max = Number(it.max) || 100; const val = Math.max(0, Math.min(max, Number(it.value) || 0));
      const pct = Math.round((val / max) * 100); const n = Math.round((pct / 100) * 14);
      return h('div', { class: 'cv-prog' }, h('b', { html: mdInline(it.label) }), h('div', {}, h('code', {}, '▰'.repeat(n) + '▱'.repeat(14 - n)), ` ${pct}%`));
    }));
    if (b.type === 'buttons') return h('div', { class: 'dc-buttons' }, (b.buttons || []).filter((x) => x.label).map((x) => h('span', { class: 'dc-btn link' }, `${x.emoji || ''} ${x.label}`, h('i', { class: 'ext' }, '↗'))));
    return null;
  });
  return h('div', { class: 'cv-card' + (card.spoiler ? ' spoiler' : ''), style: `--acc:${acc}` }, blocks, components || null);
}

function embedPreview(content, embed) {
  const parts = [];
  if (content) parts.push(h('div', { class: 'dc-content', html: md(content) }));
  if (embed && embed.enabled !== false && (embed.title || embed.description || (embed.fields || []).length || embed.image)) {
    parts.push(h('div', { class: 'dc-embed', style: `border-left-color:${embed.color || '#2f6b4f'}` },
      h('div', {},
        embed.author ? h('div', { class: 'e-author' }, fillPlain(embed.author)) : null,
        embed.title ? h('div', { class: 'e-title', html: mdInline(embed.title) }) : null,
        embed.description ? h('div', { class: 'e-desc', html: md(embed.description) }) : null,
        (embed.fields || []).length ? h('div', { class: 'e-fields' }, embed.fields.filter((f) => f.name || f.value).map((f) =>
          h('div', { class: 'e-field' + (f.inline ? ' inline' : '') }, h('b', { html: mdInline(f.name) }), h('span', { html: md(f.value) })))) : null),
      embed.thumbnail ? pic(fillPlain(embed.thumbnail), 'e-thumb', 'miniature') : h('span'),
      embed.image ? pic(fillPlain(embed.image), 'e-img', 'image') : null,
      embed.footer ? h('div', { class: 'e-footer' }, fillPlain(embed.footer)) : null));
  }
  return parts;
}

function discordMessage(holder, embed, components, withContent) {
  const idt = S.config.identity;
  const isCard = holder.format === 'card';
  const body = isCard ? [cardPreview(holder.card, components)] : [...embedPreview(withContent ? holder.content : '', embed), components];
  const filled = body.filter(Boolean);
  if (!filled.length) filled.push(h('div', { class: 'dc-content', style: 'color:#949ba4;font-style:italic' }, 'Message vide'));
  return h('div', { class: 'dc-msg' },
    pic(idt.avatar_url, 'dc-avatar', initials(idt.nickname)),
    h('div', { style: 'min-width:0;flex:1' },
      h('div', { class: 'dc-name' }, h('span', { style: `color:${signature()}` }, idt.nickname || 'Nouvelle-Aube'), h('span', { class: 'bot' }, 'APP'), h('span', { class: 'dc-time' }, "aujourd'hui à 17:12")),
      filled));
}

const VARS_HELP = () => h('div', { class: 'vars' }, 'Variables : ',
  ['{user}', '{username}', '{server}', '{memberCount}', '{avatar}'].map((v) => [h('code', { title: 'Copier', onclick: () => navigator.clipboard?.writeText(v).then(() => toast(v + ' copié'), () => {}) }, v), ' ']));

/* ---------- Éditeur de carte (Components V2) ---------- */
const BLOCKS = {
  banner: ['Bannière générée', () => ({ type: 'banner', style: 'grille', tag: 'Nouvelle-Aube', title: 'Titre', subtitle: 'Sous-titre', use_avatar: false, accent2: '' }), 'Image futuriste créée par le bot'],
  text: ['Texte', () => ({ type: 'text', content: '' }), 'Titres #, gras, petit texte -#'],
  section: ['Texte + image/bouton', () => ({ type: 'section', content: '', thumbnail: '', accessory: 'thumbnail', button: { label: '', url: '', emoji: '' } }), 'Texte avec une miniature ou un bouton à droite'],
  terminal: ['Terminal', () => ({ type: 'terminal', title: 'système', color: 'cyan', prompt: true, content: 'connexion établie\nbienvenue {username}' }), 'Texte coloré façon console'],
  progress: ['Jauges', () => ({ type: 'progress', items: [{ label: 'Objectif', value: 60, max: 100 }] }), 'Barres de progression'],
  buttons: ['Boutons-liens', () => ({ type: 'buttons', buttons: [{ label: 'Site', url: 'https://', emoji: '🌐' }] }), "Jusqu'à 5 liens"],
  gallery: ['Galerie', () => ({ type: 'gallery', images: [''] }), 'Images en grille'],
  separator: ['Séparateur', () => ({ type: 'separator', divider: true, spacing: 'small' }), 'Trait ou espace'],
};
const TEMPLATES = [
  { id: 'holo', name: 'Holo', sub: 'bannière + jauges + liens', blocks: [
    { type: 'banner', style: 'holo', tag: 'Transmission', title: 'Annonce officielle', subtitle: '{server}', use_avatar: false, accent2: '' },
    { type: 'text', content: '## Ce qui change\nÉcris ici les nouveautés, en quelques lignes claires.' },
    { type: 'progress', items: [{ label: 'Préparation de la mise à jour', value: 80, max: 100 }] },
    { type: 'separator', divider: true, spacing: 'small' },
    { type: 'buttons', buttons: [{ label: 'Règlement', url: 'https://', emoji: '📜' }, { label: 'Site', url: 'https://', emoji: '🌐' }] },
  ] },
  { id: 'terminal', name: 'Terminal', sub: 'look console, texte coloré', blocks: [
    { type: 'terminal', title: 'nouvelle-aube.sys', color: 'vert', prompt: true, content: 'initialisation…\naccès accordé à {username}\nserveur : {server}' },
    { type: 'text', content: '### Message du staff\nTon texte ici.' },
    { type: 'text', content: '-# transmission chiffrée · {memberCount} membres connectés' },
  ] },
  { id: 'signal', name: 'Signal', sub: 'texte + bouton à droite', blocks: [
    { type: 'section', content: '## Événement ce soir\nRendez-vous à 21h place de la mairie.', accessory: 'button', thumbnail: '', button: { label: 'Infos', url: 'https://', emoji: '📍' } },
    { type: 'separator', divider: true, spacing: 'small' },
    { type: 'text', content: '-# Réagis pour confirmer ta présence' },
  ] },
  { id: 'bienvenue', name: 'Arrivée', sub: 'bannière avec avatar', blocks: [
    { type: 'banner', style: 'grille', tag: 'Nouvelle arrivée', title: 'Bienvenue {username}', subtitle: '{memberCount}e membre de {server}', use_avatar: true, accent2: '' },
    { type: 'text', content: 'Salut {user} ! Une nouvelle aube commence pour toi.' },
    { type: 'separator', divider: true, spacing: 'small' },
    { type: 'text', content: '-# Lis le règlement avant tout · Bon RP' },
  ] },
];

function listEditor(arr, make, fields, refresh, max, addLabel) {
  const box = h('div', { class: 'grid', style: 'gap:8px' });
  const draw = () => {
    box.innerHTML = '';
    arr.forEach((it, i) => box.append(h('div', { class: 'list-row' },
      fields.map(([key, label, opts]) => field(label, opts?.type === 'number' ? numIn(it, key, { min: 0, max: 999999 }) : textIn(it, key, { onInput: refresh, ...(opts || {}) }))),
      h('button', { class: 'icon-btn danger', title: 'Retirer', 'aria-label': 'Retirer', onclick: () => { arr.splice(i, 1); touch(); draw(); refresh(); } }, '×'))));
    if (arr.length < max) box.append(h('button', { class: 'btn small', onclick: () => { arr.push(make()); touch(); draw(); refresh(); } }, addLabel));
  };
  draw();
  // les champs numériques n'appellent pas refresh : on rafraîchit à la sortie du champ
  box.addEventListener('change', refresh);
  return box;
}

function blockBody(b, refresh) {
  if (b.type === 'text') return textIn(b, 'content', { multiline: true, rows: 3, onInput: refresh, placeholder: '## Titre\nTon texte… (-# pour un petit texte gris)' });
  if (b.type === 'section') {
    b.button = b.button || { label: '', url: '', emoji: '' };
    const acc = h('div');
    const drawAcc = () => {
      acc.innerHTML = '';
      acc.append(b.accessory === 'button'
        ? h('div', { class: 'grid g3' }, field('Texte du bouton', textIn(b.button, 'label', { onInput: refresh })), field('Lien', textIn(b.button, 'url', { onInput: refresh, placeholder: 'https://' })), field('Emoji', textIn(b.button, 'emoji', { onInput: refresh })))
        : field('Image à droite (URL ou {avatar})', textIn(b, 'thumbnail', { onInput: refresh, placeholder: 'https://…' })));
    };
    drawAcc();
    return h('div', { class: 'grid', style: 'gap:8px' }, textIn(b, 'content', { multiline: true, rows: 3, onInput: refresh }),
      field('À droite', selectIn(b, 'accessory', [['thumbnail', 'Une image'], ['button', 'Un bouton-lien']], () => { drawAcc(); refresh(); })), acc);
  }
  if (b.type === 'separator') return h('div', { class: 'row' }, checkLine(b, 'divider', 'Trait visible', refresh), selectIn(b, 'spacing', [['small', 'Espace petit'], ['large', 'Espace grand']], refresh));
  if (b.type === 'gallery') {
    const holder = { v: (b.images || []).join('\n') };
    return field('Images (une URL par ligne, 10 max)', textIn(holder, 'v', { multiline: true, rows: 3, onInput: () => { b.images = holder.v.split('\n').map((x) => x.trim()).filter(Boolean); refresh(); } }));
  }
  if (b.type === 'banner') return h('div', { class: 'grid', style: 'gap:10px' },
    h('div', { class: 'grid g3' },
      field('Style', selectIn(b, 'style', [['grille', 'Grille néon'], ['holo', 'Hologramme'], ['aurore', 'Aurore'], ['nuit', 'Nuit étoilée']], refresh)),
      field('Petit texte (haut)', textIn(b, 'tag', { onInput: refresh })),
      field('Seconde couleur', colorIn(b, 'accent2', refresh, '#8fd3c8'))),
    h('div', { class: 'grid g2' }, field('Titre', textIn(b, 'title', { onInput: refresh })), field('Sous-titre', textIn(b, 'subtitle', { onInput: refresh }))),
    checkLine(b, 'use_avatar', "Mettre l'avatar du membre dans le cercle", refresh));
  if (b.type === 'terminal') return h('div', { class: 'grid', style: 'gap:10px' },
    h('div', { class: 'grid g3' }, field('Titre', textIn(b, 'title', { onInput: refresh })),
      field('Couleur', selectIn(b, 'color', Object.keys(ANSI_CSS).map((k) => [k, k[0].toUpperCase() + k.slice(1)]), refresh)),
      field('Chevron ›', h('div', { style: 'padding-top:6px' }, toggleIn(b, 'prompt', refresh, 'Chevron')))),
    textIn(b, 'content', { multiline: true, rows: 3, onInput: refresh }));
  if (b.type === 'progress') { b.items = b.items || []; return listEditor(b.items, () => ({ label: '', value: 50, max: 100 }), [['label', 'Nom'], ['value', 'Valeur', { type: 'number' }], ['max', 'Sur', { type: 'number' }]], refresh, 10, '+ Ajouter une jauge'); }
  if (b.type === 'buttons') { b.buttons = b.buttons || []; return listEditor(b.buttons, () => ({ label: '', url: 'https://', emoji: '' }), [['label', 'Texte'], ['url', 'Lien'], ['emoji', 'Emoji']], refresh, 5, '+ Ajouter un bouton'); }
  return null;
}

function cardEditor(card, refresh) {
  const box = h('div', { class: 'grid', style: 'gap:10px' });
  const draw = () => {
    box.innerHTML = '';
    card.blocks.forEach((b, i) => {
      const move = (d) => { const j = i + d; if (j < 0 || j >= card.blocks.length) return; [card.blocks[i], card.blocks[j]] = [card.blocks[j], card.blocks[i]]; touch(); draw(); refresh(); };
      box.append(h('div', { class: 'block' },
        h('div', { class: 'block-head' },
          h('span', { class: 'block-tag' }, BLOCKS[b.type]?.[0] || b.type), h('span', { class: 'spacer' }),
          h('button', { class: 'icon-btn', title: 'Monter', 'aria-label': 'Monter', onclick: () => move(-1) }, '↑'),
          h('button', { class: 'icon-btn', title: 'Descendre', 'aria-label': 'Descendre', onclick: () => move(1) }, '↓'),
          h('button', { class: 'icon-btn', title: 'Dupliquer', 'aria-label': 'Dupliquer', onclick: () => { card.blocks.splice(i + 1, 0, structuredClone(b)); touch(); draw(); refresh(); } }, '⧉'),
          h('button', { class: 'icon-btn danger', title: 'Supprimer', 'aria-label': 'Supprimer', onclick: () => { card.blocks.splice(i, 1); touch(); draw(); refresh(); } }, '×')),
        blockBody(b, refresh)));
    });
    box.append(h('div', { class: 'block-add' }, Object.entries(BLOCKS).map(([k, [label, make, hint]]) =>
      h('button', { class: 'add-tile', title: hint, disabled: card.blocks.length >= 30, onclick: () => { card.blocks.push(make()); touch(); draw(); refresh(); } }, h('b', {}, '+ ' + label), h('small', {}, hint)))));
  };
  draw();
  const tpl = h('div', { class: 'tpl-row' }, h('span', { class: 'hint' }, 'Modèles :'), TEMPLATES.map((t) =>
    h('button', { class: 'tpl', onclick: async () => {
      if (card.blocks.length && !(await ask(`Appliquer le modèle « ${t.name} » ?`, 'Les blocs actuels de ce message seront remplacés.', 'Appliquer'))) return;
      card.blocks = structuredClone(t.blocks); touch(); draw(); refresh();
    } }, h('b', {}, t.name), h('small', {}, t.sub))));
  return h('div', { class: 'grid', style: 'gap:12px' },
    tpl,
    h('div', { class: 'grid g2' },
      field('Couleur de la barre', colorIn(card, 'accent', refresh, signature())),
      field('Flouté (spoiler)', h('div', { style: 'padding-top:6px' }, toggleIn(card, 'spoiler', refresh, 'Spoiler')))),
    box, VARS_HELP());
}

/* ---------- Éditeur d'embed classique ---------- */
function embedForm(holder, embed, refresh, withContent) {
  const R = { onInput: refresh };
  const fieldsBox = h('div', { class: 'grid', style: 'gap:10px' });
  const drawFields = () => {
    fieldsBox.innerHTML = '';
    embed.fields = embed.fields || [];
    embed.fields.forEach((f, i) => fieldsBox.append(h('div', { class: 'sub-card', style: 'margin:0' },
      h('div', { class: 'grid g2' }, field('Nom', textIn(f, 'name', R)), field('Valeur', textIn(f, 'value', R))),
      h('div', { class: 'row', style: 'margin-top:10px' }, checkLine(f, 'inline', 'Sur la même ligne', refresh), h('span', { class: 'spacer' }),
        h('button', { class: 'btn small danger', onclick: () => { embed.fields.splice(i, 1); touch(); drawFields(); refresh(); } }, 'Supprimer')))));
    if (embed.fields.length < 25) fieldsBox.append(h('button', { class: 'btn small', onclick: () => { embed.fields.push({ name: '', value: '', inline: false }); touch(); drawFields(); refresh(); } }, '+ Ajouter un champ'));
  };
  drawFields();
  return h('div', { class: 'grid', style: 'gap:12px' },
    withContent ? field('Texte au-dessus (hors embed)', textIn(holder, 'content', { ...R, multiline: true, rows: 2 })) : null,
    checkLine(embed, 'enabled', 'Afficher un embed', refresh),
    h('div', { class: 'grid g2' }, field('Titre', textIn(embed, 'title', R)), field('Couleur', colorIn(embed, 'color', refresh))),
    field('Description', textIn(embed, 'description', { ...R, multiline: true, rows: 5 })),
    h('div', { class: 'grid g2' }, field('Image (URL)', textIn(embed, 'image', { ...R, placeholder: 'https://…' })), field('Miniature (URL)', textIn(embed, 'thumbnail', { ...R, placeholder: 'https://… ou {avatar}' }))),
    h('div', { class: 'grid g2' }, field('Auteur', textIn(embed, 'author', R)), field('Pied de page', textIn(embed, 'footer', R))),
    checkLine(embed, 'timestamp', "Afficher l'heure d'envoi"),
    h('details', { class: 'fold' }, h('summary', {}, h('b', {}, 'Champs'), h('span', { class: 'badge' }, String((embed.fields || []).length))), h('div', { class: 'fold-body' }, fieldsBox)),
    VARS_HELP());
}

/* ---------- Éditeur de message : carte OU embed, avec aperçu ---------- */
// wide : mise en page large (annonces) + option « pleine largeur sur Discord »
function messageEditor(holder, { components, withContent = true, wide = false } = {}) {
  holder.format = holder.format || 'embed';
  holder.card = holder.card || emptyCard();
  holder.card.blocks = holder.card.blocks || [];
  holder.embed = holder.embed || emptyEmbed();
  const pv = h('div');
  const pvWrap = h('div', { class: 'preview-wrap' + (wide && holder.wide !== false ? ' wide' : '') }, h('div', { class: 'pv-label' }, 'Aperçu sur Discord'), pv);
  const refresh = () => {
    pv.innerHTML = '';
    pv.append(discordMessage(holder, holder.embed, components ? components() : null, withContent));
    if (wide) pvWrap.classList.toggle('wide', !!holder.wide);
  };
  const formBox = h('div');
  const seg = h('div', { class: 'seg', role: 'tablist' });
  const drawForm = () => {
    seg.innerHTML = '';
    [['card', 'Carte ✦ nouveau format'], ['embed', 'Embed classique']].forEach(([k, l]) =>
      seg.append(h('button', { class: holder.format === k ? 'on' : '', role: 'tab', 'aria-selected': String(holder.format === k), onclick: () => { holder.format = k; touch(); drawForm(); refresh(); } }, l)));
    formBox.innerHTML = '';
    formBox.append(holder.format === 'card'
      ? cardEditor(holder.card, refresh)
      : embedForm(holder, holder.embed, refresh, withContent));
  };
  drawForm(); refresh();
  const top = h('div', { class: 'row' }, seg, h('span', { class: 'spacer' }),
    wide ? checkLine(holder, 'wide', 'Pleine largeur sur Discord', refresh) : null);
  const wrap = wide
    ? h('div', { class: 'msg-editor stacked' }, pvWrap, h('div', { class: 'grid', style: 'gap:14px' }, top, formBox))
    : h('div', { class: 'msg-editor' }, h('div', { class: 'grid', style: 'gap:14px;align-content:start' }, top, formBox), pvWrap);
  wrap.refresh = refresh;
  return wrap;
}

/* ---------------------------------------------------------------------
   Chargement / enregistrement / actions
   --------------------------------------------------------------------- */
async function loadGuilds() {
  S.guilds = await API.guilds();
  if (!S.guilds.find((g) => g.guild_id === S.gid)) S.gid = S.guilds[0]?.guild_id || null;
  if (!LIVE) for (const g of S.guilds) S.accents[g.guild_id] = demoDb().configs[g.guild_id]?.identity?.accent;
}
async function loadGuild(gid) {
  S.gid = gid; store.set('na_gid', gid);
  S.guild = S.guilds.find((g) => g.guild_id === gid) || null;
  const d = await API.guildData(gid);
  S.config = merge(defaults(), d.config);
  S.saved = JSON.stringify(S.config);
  S.tickets = d.tickets; S.admins = d.admins;
  S.accents[gid] = S.config.identity.accent;
  applyAmbiance();
}
async function reloadConfig() {
  const d = await API.guildData(S.gid);
  S.config = merge(defaults(), d.config); S.saved = JSON.stringify(S.config);
}
async function save() {
  const err = await API.save(S.gid, S.config);
  if (err) { toast("Erreur à l'enregistrement : " + err, true); return false; }
  S.saved = JSON.stringify(S.config);
  S.accents[S.gid] = S.config.identity.accent;
  touch();
  toast(LIVE ? 'Enregistré ✓ — le bot applique les changements.' : 'Enregistré ✓ (démo)');
  renderSide();
  return true;
}
async function runAction(type, payload, btn, okMsg) {
  if (isDirty() && !(await save())) return;
  const label = btn?.textContent;
  if (btn) { btn.disabled = true; btn.textContent = 'Envoi au bot…'; }
  const res = await API.action(S.gid, type, payload);
  if (btn) { btn.disabled = false; btn.textContent = label; }
  if (res.status === 'error') return toast('❌ ' + res.error, true);
  toast((okMsg || (res.result?.edited ? 'Message mis à jour ✓' : 'Publié ✓')) + (LIVE ? '' : ' (démo)'));
  await reloadConfig();
  renderMain();
}

/* ---------------------------------------------------------------------
   Onglets
   --------------------------------------------------------------------- */
const card = (title, sub, ...body) => h('section', { class: 'card' }, h('div', { class: 'card-head' }, h('h2', {}, title)), sub ? h('p', { class: 'card-sub' }, sub) : null, body);
const cardToggle = (title, obj, key, sub, ...body) => h('section', { class: 'card' },
  h('div', { class: 'card-head' }, h('h2', { class: 'grow' }, title), h('span', { class: 'onoff' }, obj[key] ? 'Actif' : 'Inactif'), toggleIn(obj, key, () => renderMain(), title)),
  sub ? h('p', { class: 'card-sub' }, sub) : null, body);
const publishBtn = (done, type, payload) => h('button', { class: 'btn primary', onclick: (e) => runAction(type, payload, e.currentTarget) }, done ? 'Mettre à jour sur Discord' : 'Publier sur Discord');

function tabOverview() {
  const c = S.config;
  const open = S.tickets.filter((t) => t.status === 'open').length;
  const mods = [
    ['Arrivées', c.welcome.enabled, c.welcome.channel_id ? `#${chanName(c.welcome.channel_id) || '?'} · ${c.welcome.format === 'card' ? 'carte' : 'embed'}` : 'aucun salon', 'welcome'],
    ['Départs', c.goodbye.enabled, c.goodbye.channel_id ? '#' + (chanName(c.goodbye.channel_id) || '?') : 'aucun salon', 'welcome'],
    ['Logs', c.logs.enabled, `${Object.values(c.logs.channels).filter(Boolean).length} salon(s) configuré(s)`, 'logs'],
    ['Tickets', c.tickets.enabled, `${c.tickets.types.length} type(s) · panneau ${c.tickets.panel.message_id ? 'publié' : 'non publié'}`, 'tickets'],
    ['Rôles', c.role_panels.length > 0, `${c.role_panels.length} panneau(x)`, 'roles'],
    ['Annonces', c.embeds.length > 0, `${c.embeds.length} message(s)`, 'embeds'],
  ];
  return [
    h('div', { class: 'stats' },
      [[S.guild.member_count, 'membres'], [open, 'tickets ouverts'], [c.role_panels.length + c.embeds.length, 'messages gérés'], [S.admins.length, 'personnes ont accès']]
        .map(([n, l]) => h('div', { class: 'stat' }, h('b', {}, n), h('span', {}, l)))),
    h('div', { class: 'two' },
      card('Modules', null, h('div', { class: 'module-list' }, mods.map(([name, on, info, tab]) =>
        h('button', { class: 'mod', onclick: () => go(tab) }, h('i', { class: 'dot ' + (on ? 'on' : '') }),
          h('span', { class: 'txt' }, h('b', {}, name), h('small', {}, info)), h('span', { class: 'arrow' }, '→'))))),
      card('Identité du bot ici', 'Ce que les membres de ce serveur voient.', profileCard(), h('div', { class: 'row end', style: 'margin-top:14px' }, h('button', { class: 'btn', onclick: () => go('identity') }, 'Personnaliser →')))),
  ];
}

function profileCard() {
  const id = S.config.identity;
  const acc = signature();
  return h('div', { class: 'profile', style: `--acc:${acc}` },
    h('div', { class: 'p-banner' }, okUrl(id.banner_url) ? pic(id.banner_url, 'p-banner-img', '') : null),
    pic(id.avatar_url, 'p-avatar', initials(id.nickname)),
    h('div', { class: 'p-body' },
      h('div', { class: 'p-name' }, id.nickname || 'Nouvelle-Aube', h('span', { class: 'bot' }, 'APP')),
      h('div', { class: 'p-handle' }, 'nouvelle-aube · sur ' + S.guild.name),
      id.bio ? h('div', { class: 'p-bio', html: md(id.bio) }) : h('div', { class: 'p-bio muted' }, 'Pas encore de bio.')));
}

function tabIdentity() {
  const id = S.config.identity;
  const prof = h('div');
  const redraw = () => { prof.innerHTML = ''; prof.append(profileCard()); };
  redraw();
  return [
    h('div', { class: 'two wide-left' },
      card('Le bot sur ce serveur', "Chaque Discord peut avoir un bot différent : nom, photo, bannière et bio propres à ce serveur. Les 3 autres serveurs ne voient pas ces changements.",
        h('div', { class: 'grid g2' },
          field('Pseudo sur ce serveur', textIn(id, 'nickname', { onInput: redraw, placeholder: 'Nouvelle-Aube', max: 32 })),
          field('Couleur signature', colorIn(id, 'accent', () => { redraw(); applyAmbiance(); S.accents[S.gid] = id.accent; }))),
        h('div', { class: 'grid g2', style: 'margin-top:14px' },
          field('Avatar (URL d’image)', textIn(id, 'avatar_url', { onInput: redraw, placeholder: 'https://…png' })),
          field('Bannière (URL d’image)', textIn(id, 'banner_url', { onInput: redraw, placeholder: 'https://…png' }))),
        h('div', { style: 'margin-top:14px' }, field('Bio', textIn(id, 'bio', { multiline: true, rows: 3, onInput: redraw, max: 190 }), '190 caractères max. Le markdown fonctionne.')),
        h('div', { class: 'row end', style: 'margin-top:16px' },
          h('button', { class: 'btn primary', onclick: (e) => runAction('apply_identity', {}, e.currentTarget, 'Identité appliquée sur Discord ✓') }, 'Appliquer sur Discord'))),
      h('div', {}, h('div', { class: 'pv-label', style: 'margin:4px 0 10px;color:var(--ink-3)' }, 'Profil vu par les membres'), prof)),
    h('p', { class: 'hint' }, 'Le statut (« Regarde Nouvelle-Aube ») reste le même sur tous les serveurs : Discord ne permet pas un statut différent par serveur. L’apparence du site se règle dans l’onglet Studio.'),
  ];
}

/* ---------- Studio : nom, couleur et salutation du site, propres à chaque Discord ---------- */
function refreshChrome() {
  applyAmbiance();
  renderSide();
  const head = document.querySelector('.entete');
  if (head) head.replaceWith(entete());
}
function tabStudio() {
  const st = S.config.studio, id = S.config.identity;
  const mini = h('div');
  const drawMini = () => {
    mini.innerHTML = '';
    mini.append(h('div', { class: 'mini-marque' },
      okUrl(st.logo_url) ? pic(st.logo_url, 'logo', '') : h('span', { class: 'point', style: 'width:6px;height:6px;border-radius:50%;background:var(--accent)' }),
      h('span', { class: 'nom' }, st.name || 'Nouvelle-Aube')));
  };
  drawMini();
  const sw = h('div', { class: 'swatches', role: 'radiogroup', 'aria-label': 'Couleur du serveur' });
  const drawSw = () => {
    sw.innerHTML = '';
    Object.entries(AMB).forEach(([k, am]) => sw.append(h('button', {
      class: 'swatch' + (signature().toLowerCase() === am.accent ? ' on' : ''), role: 'radio', 'aria-checked': String(signature().toLowerCase() === am.accent), style: `--c:${am.accent}`,
      onclick: () => { id.ambiance = k; id.accent = am.accent; S.accents[S.gid] = am.accent; touch(); drawSw(); refreshChrome(); },
    }, h('i'), am.name)));
  };
  drawSw();
  return [
    card('Le site pour ce serveur', 'Même thème que ta compta pour les 4 Discord. Ici tu changes ce qui les distingue : le nom dans le cadre, le logo, la salutation et la couleur.',
      h('div', { class: 'two' },
        h('div', { class: 'grid', style: 'gap:14px' },
          field('Nom dans le cadre', textIn(st, 'name', { onInput: () => { drawMini(); renderSide(); }, placeholder: 'Nouvelle-Aube' })),
          field('Salutation', textIn(st, 'greeting', { onInput: () => { const el = document.querySelector('.salut'); if (el) { el.firstChild.textContent = `${st.greeting || hello()}, `; } }, placeholder: hello() }), 'Affichée en grand sur l’aperçu : « Bonjour, Alex ».'),
          field('Logo (URL d’image)', textIn(st, 'logo_url', { onInput: () => { drawMini(); renderSide(); }, placeholder: 'https://…png' }), 'Remplace le petit point vert dans le cadre.')),
        h('div', {}, h('div', { class: 'hint', style: 'margin-bottom:10px' }, 'Aperçu du cadre'), mini))),
    card('Couleur du serveur', 'Elle remplace le vert de la compta sur ce serveur : boutons, menu, lueur du fond… et elle colore aussi les cartes, les tickets et les panneaux sur Discord.',
      sw,
      h('div', { class: 'grid g3', style: 'margin-top:16px' },
        field('Ou une couleur précise', colorIn(id, 'accent', () => { S.accents[S.gid] = id.accent; drawSw(); refreshChrome(); })))),
  ];
}

function tabWelcome() {
  const w = S.config.welcome, g = S.config.goodbye;
  return [
    cardToggle('Bienvenue', w, 'enabled', 'Envoyé quand quelqu’un rejoint le serveur.',
      h('div', { class: 'grid g2', style: 'margin-bottom:16px' }, field('Salon', channelIn(w, 'channel_id')), field('Rôles donnés automatiquement', multiIn(w, 'autoroles', 'role'))),
      messageEditor(w),
      h('div', { class: 'sub-card', style: 'margin-top:16px' }, checkLine(w.dm, 'enabled', 'Envoyer aussi un message privé'),
        h('div', { style: 'margin-top:10px' }, textIn(w.dm, 'content', { multiline: true, rows: 2, placeholder: 'Bienvenue sur {server} ! Pense à lire le règlement.' }))),
      h('div', { class: 'row end', style: 'margin-top:14px' }, h('button', { class: 'btn', onclick: (e) => runAction('test_welcome', { user_id: me().id }, e.currentTarget, 'Message de test envoyé ✓') }, '▶ Tester avec mon compte'))),
    cardToggle('Départ', g, 'enabled', 'Envoyé quand quelqu’un quitte le serveur.',
      h('div', { class: 'grid g2', style: 'margin-bottom:16px' }, field('Salon', channelIn(g, 'channel_id'))),
      messageEditor(g),
      h('div', { class: 'row end', style: 'margin-top:14px' }, h('button', { class: 'btn', onclick: (e) => runAction('test_goodbye', { user_id: me().id }, e.currentTarget, 'Message de test envoyé ✓') }, '▶ Tester'))),
  ];
}

function tabLogs() {
  const l = S.config.logs;
  const cats = [['messages', 'Messages', 'supprimés / modifiés'], ['members', 'Membres', 'arrivées, départs, pseudos'], ['roles', 'Rôles', 'donnés / retirés, créés'],
    ['channels', 'Salons', 'créés / supprimés'], ['voice', 'Vocal', 'connexions, déplacements'], ['moderation', 'Modération', 'bans, expulsions'], ['tickets', 'Tickets', 'ouvertures, fermetures + transcripts']];
  const ev = [['message_delete', 'Message supprimé'], ['message_edit', 'Message modifié'], ['member_join', 'Arrivée'], ['member_leave', 'Départ'], ['member_nickname', 'Changement de pseudo'],
    ['member_roles', 'Rôles d’un membre'], ['role_create', 'Rôle créé'], ['role_delete', 'Rôle supprimé'], ['channel_create', 'Salon créé'], ['channel_delete', 'Salon supprimé'], ['voice', 'Vocal'], ['ban', 'Bans / expulsions']];
  return [
    cardToggle('Salons de logs', l, 'enabled', 'Un seul salon pour tout, ou un par catégorie. Laisse vide pour ne pas enregistrer.',
      h('div', { class: 'grid g2' }, cats.map(([k, name, hint]) => field(name, channelIn(l.channels, k), hint)))),
    card('Événements', 'Ce que le bot enregistre.', h('div', { class: 'grid g3' }, ev.map(([k, label]) => checkLine(l.events, k, label)))),
    card('Salons ignorés', 'Les messages supprimés / modifiés ici ne sont pas enregistrés.', multiIn(l, 'ignored_channels', 'channel')),
  ];
}

function tabTickets() {
  const t = S.config.tickets;
  const panelButtons = () => (t.panel.style === 'select' || t.types.length > 5)
    ? h('div', { class: 'dc-select' }, 'Choisis le type de ticket…', h('span', {}, '▾'))
    : h('div', { class: 'dc-buttons' }, t.types.map((x) => h('span', { class: 'dc-btn' }, `${x.emoji || ''} ${x.label || 'Sans nom'}`)));
  const editor = messageEditor(t.panel, { components: panelButtons, withContent: false });
  const typesBox = h('div');
  const drawTypes = () => {
    typesBox.innerHTML = '';
    t.types.forEach((x, i) => typesBox.append(h('div', { class: 'sub-card' },
      h('div', { class: 'grid g3' }, field('Nom', textIn(x, 'label', { onInput: editor.refresh })), field('Emoji', textIn(x, 'emoji', { onInput: editor.refresh, placeholder: '🎫' })), field('Description (menu)', textIn(x, 'description'))),
      h('div', { class: 'grid g2', style: 'margin-top:12px' }, field('Catégorie (sinon celle par défaut)', channelIn(x, 'category_id', [4])), field('Staff en plus pour ce type', multiIn(x, 'staff_roles', 'role'))),
      h('div', { class: 'row end', style: 'margin-top:10px' }, h('button', { class: 'btn small danger', disabled: t.types.length <= 1, onclick: () => { t.types.splice(i, 1); touch(); drawTypes(); editor.refresh(); } }, 'Supprimer ce type')))));
    if (t.types.length < 25) typesBox.append(h('button', { class: 'btn', onclick: () => { t.types.push({ id: uid(), label: 'Nouveau type', emoji: '', description: '', category_id: '', staff_roles: [] }); touch(); drawTypes(); editor.refresh(); } }, '+ Ajouter un type de ticket'));
  };
  drawTypes();
  const history = S.tickets.length
    ? h('table', { class: 'stack' }, h('thead', {}, h('tr', {}, ['N°', 'Membre', 'Type', 'Statut', 'Ouvert le', ''].map((x) => h('th', {}, x)))),
        h('tbody', {}, S.tickets.map((tk) => h('tr', {},
          h('td', { 'data-l': 'N°' }, '#' + tk.id), h('td', { 'data-l': 'Membre' }, tk.username || tk.user_id), h('td', { 'data-l': 'Type' }, tk.type_label || '—'),
          h('td', { 'data-l': 'Statut' }, h('span', { class: 'badge ' + (tk.status === 'open' ? 'on' : '') }, tk.status === 'open' ? 'Ouvert' : 'Fermé')),
          h('td', { 'data-l': 'Ouvert le' }, new Date(tk.opened_at).toLocaleString('fr-BE', { dateStyle: 'short', timeStyle: 'short' })),
          h('td', { 'data-l': '' }, tk.transcript ? h('button', { class: 'btn small', onclick: () => modal(`Ticket #${tk.id} — ${tk.username}`, tk.transcript) }, 'Transcript') : null)))))
    : h('div', { class: 'empty' }, 'Aucun ticket pour le moment.');
  return [
    cardToggle('Réglages', t, 'enabled', null,
      h('div', { class: 'grid g2' },
        field('Catégorie des tickets', channelIn(t, 'category_id', [4])), field('Rôles staff (voient tous les tickets)', multiIn(t, 'staff_roles', 'role')),
        field('Tickets ouverts max par membre', numIn(t, 'max_per_user', { min: 1, max: 10 })), field('Nom du salon', textIn(t, 'name_format'), 'Ex : ticket-{username}')),
      h('div', { style: 'margin-top:14px' }, field('Message à l’ouverture', textIn(t, 'open_message', { multiline: true, rows: 3 })))),
    card('Types de tickets', 'Un bouton (ou une option du menu) par type.', typesBox),
    card('Panneau de tickets', 'Le message que les membres voient pour ouvrir un ticket.',
      h('div', { class: 'grid g2', style: 'margin-bottom:16px' }, field('Salon du panneau', channelIn(t.panel, 'channel_id')),
        field('Affichage', selectIn(t.panel, 'style', [['buttons', 'Boutons (5 max)'], ['select', 'Menu déroulant']], editor.refresh))),
      editor,
      h('div', { class: 'row end', style: 'margin-top:14px' }, t.panel.message_id ? h('span', { class: 'hint' }, 'Déjà publié — republier met le message à jour.') : null, publishBtn(t.panel.message_id, 'publish_ticket_panel', {}))),
    card('Historique', '50 derniers tickets.', history),
  ];
}

function foldCard(item, title, badges, body) {
  const det = h('details', { class: 'fold card', open: S.open.has(item.id) },
    h('summary', {}, h('h2', { class: 'grow' }, title || 'Sans nom'), badges), h('div', { class: 'fold-body' }, body));
  det.addEventListener('toggle', () => (det.open ? S.open.add(item.id) : S.open.delete(item.id)));
  return det;
}

function tabRoles() {
  const list = S.config.role_panels;
  const add = () => {
    const id = uid();
    list.push({ id, name: 'Nouveau panneau', channel_id: '', message_id: '', style: 'buttons', unique: false, placeholder: 'Choisis tes rôles…', format: 'card',
      card: emptyCard([{ type: 'text', content: '## Choisis tes rôles\nClique pour prendre un rôle, re-clique pour le retirer.' }, { type: 'separator', divider: true, spacing: 'small' }]),
      embed: { ...emptyEmbed(), title: 'Choisis tes rôles', description: 'Clique sur un bouton pour prendre ou retirer un rôle.' }, roles: [] });
    S.open.add(id); touch(); renderMain();
  };
  return [
    h('div', { class: 'toolbar' }, h('p', {}, 'Les membres prennent un rôle en cliquant. Place le rôle du bot au-dessus des rôles à donner.'), h('button', { class: 'btn primary', onclick: add }, '+ Nouveau panneau')),
    list.length ? list.map((p, idx) => {
      const comps = () => p.style === 'select'
        ? h('div', { class: 'dc-select' }, p.placeholder || 'Choisis tes rôles…', h('span', {}, '▾'))
        : h('div', { class: 'dc-buttons' }, p.roles.filter((r) => r.role_id).map((r) => h('span', { class: 'dc-btn ' + (r.button_style || '') }, `${r.emoji || ''} ${r.label || roleOf(r.role_id)?.name || ''}`)));
      const editor = messageEditor(p, { components: comps, withContent: false });
      const rolesBox = h('div');
      const drawRoles = () => {
        rolesBox.innerHTML = '';
        p.roles.forEach((r, i) => {
          const sel = h('select', {}, h('option', { value: '' }, '— Choisir un rôle —'), roles().map((x) => h('option', { value: x.id }, x.name)));
          sel.value = r.role_id || '';
          sel.addEventListener('change', () => { r.role_id = sel.value; touch(); editor.refresh(); });
          rolesBox.append(h('div', { class: 'sub-card' },
            h('div', { class: 'grid g4' }, field('Rôle', sel), field('Texte du bouton', textIn(r, 'label', { onInput: editor.refresh, placeholder: 'nom du rôle' })), field('Emoji', textIn(r, 'emoji', { onInput: editor.refresh })),
              p.style === 'select' ? field('Description', textIn(r, 'description'))
                : field('Couleur du bouton', selectIn(r, 'button_style', [['secondary', 'Gris'], ['primary', 'Bleu'], ['success', 'Vert'], ['danger', 'Rouge']], editor.refresh))),
            h('div', { class: 'row end', style: 'margin-top:8px' }, h('button', { class: 'btn small danger', onclick: () => { p.roles.splice(i, 1); touch(); drawRoles(); editor.refresh(); } }, 'Retirer'))));
        });
        if (p.roles.length < 25) rolesBox.append(h('button', { class: 'btn', onclick: () => { p.roles.push({ role_id: '', label: '', emoji: '', button_style: 'secondary', description: '' }); touch(); drawRoles(); } }, '+ Ajouter un rôle'));
      };
      drawRoles();
      return foldCard(p, p.name, [h('span', { class: 'badge ' + (p.message_id ? 'on' : '') }, p.message_id ? 'Publié' : 'Brouillon'), h('span', { class: 'badge' }, `${p.roles.length} rôle(s)`)], [
        h('div', { class: 'grid g4', style: 'margin-bottom:16px' }, field('Nom (interne)', textIn(p, 'name')), field('Salon', channelIn(p, 'channel_id')),
          field('Affichage', selectIn(p, 'style', [['buttons', 'Boutons'], ['select', 'Menu déroulant']], () => { drawRoles(); editor.refresh(); })),
          field('Un seul rôle à la fois', h('div', { style: 'padding-top:6px' }, toggleIn(p, 'unique', null, 'Un seul rôle')))),
        editor,
        h('h3', { style: 'margin:22px 0 10px' }, 'Rôles du panneau'), rolesBox,
        h('div', { class: 'row', style: 'margin-top:16px' },
          h('button', { class: 'btn danger', onclick: async () => { if (await ask('Supprimer ce panneau ?', 'Le message déjà posté sur Discord restera : supprime-le à la main.', 'Supprimer')) { list.splice(idx, 1); touch(); renderMain(); } } }, 'Supprimer le panneau'),
          h('span', { class: 'spacer' }), publishBtn(p.message_id, 'publish_role_panel', { id: p.id }))]);
    }) : card('Aucun panneau', 'Crée ton premier panneau de rôles avec le bouton ci-dessus.'),
  ];
}

function tabEmbeds() {
  const list = S.config.embeds;
  const add = () => {
    const id = uid();
    list.push({ id, name: 'Nouvelle annonce', channel_id: '', message_id: '', content: '', format: 'card', wide: true,
      card: emptyCard(structuredClone(TEMPLATES[0].blocks)),
      embed: { ...emptyEmbed(), title: 'Titre', description: 'Ton texte ici…' } });
    S.open.add(id); touch(); renderMain();
  };
  return [
    h('div', { class: 'toolbar' }, h('p', { class: 'hint' }, 'Une fois publiée, une annonce se modifie ici et le message se met à jour sur Discord.'), h('button', { class: 'btn primary', onclick: add }, '+ Nouvelle annonce')),
    list.length ? list.map((e, idx) => foldCard(e, e.name, [
      h('span', { class: 'badge ' + (e.message_id ? 'on' : '') }, e.message_id ? 'Publié' : 'Brouillon'),
      h('span', { class: 'badge' }, e.format === 'card' ? 'Carte' : 'Embed'),
      e.channel_id ? h('span', { class: 'badge' }, '#' + (chanName(e.channel_id) || '?')) : null], [
      h('div', { class: 'grid g2', style: 'margin-bottom:16px' }, field('Nom (interne)', textIn(e, 'name')), field('Salon', channelIn(e, 'channel_id'))),
      messageEditor(e, { wide: true }),
      h('div', { class: 'row', style: 'margin-top:16px' },
        h('button', { class: 'btn danger', onclick: async () => { if (await ask('Supprimer cette annonce du site ?', 'Le message déjà posté sur Discord restera.', 'Supprimer')) { list.splice(idx, 1); touch(); renderMain(); } } }, 'Supprimer'),
        h('button', { class: 'btn', onclick: () => { const c = structuredClone(e); c.id = uid(); c.name += ' (copie)'; c.message_id = ''; list.push(c); S.open.add(c.id); touch(); renderMain(); } }, 'Dupliquer'),
        e.message_id ? h('button', { class: 'btn', title: 'La prochaine publication créera un nouveau message', onclick: () => { e.message_id = ''; touch(); renderMain(); } }, 'Détacher du message') : null,
        h('span', { class: 'spacer' }), publishBtn(e.message_id, 'publish_embed', { id: e.id }))])) : card('Aucune annonce', 'Crée ta première annonce avec le bouton ci-dessus.'),
  ];
}

function tabAccess() {
  return [
    card('Qui peut gérer ce serveur ?', 'Automatiquement : le propriétaire et ceux qui ont « Administrateur » ou « Gérer le serveur ». Ajoute des rôles staff qui auront aussi accès à CE serveur sur le site.',
      field('Rôles avec accès au site', multiIn(S.config, 'dashboard_roles', 'role'))),
    card('Personnes ayant accès', 'Liste tenue à jour par le bot.',
      S.admins.length ? h('div', { class: 'chips' }, S.admins.map((a) => h('span', { class: 'chip', style: 'padding-right:10px' }, a.username || a.discord_id))) : h('div', { class: 'empty' }, 'Personne pour le moment.')),
  ];
}

function modal(title, text) {
  const back = h('div', { class: 'modal-back', onclick: (e) => e.target === back && back.remove() },
    h('div', { class: 'modal' },
      h('header', {}, h('h3', {}, title),
        h('button', { class: 'btn small', onclick: () => navigator.clipboard?.writeText(text).then(() => toast('Transcript copié'), () => toast('Copie impossible ici', true)) }, 'Copier'),
        h('button', { class: 'btn small ghost', onclick: () => back.remove() }, 'Fermer')),
      h('pre', {}, text)));
  document.body.append(back);
}

/* ---------------------------------------------------------------------
   Rendu : fond, menu, en-tête, contenu (thème de la compta)
   --------------------------------------------------------------------- */
const FOND_SVG = `<svg viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice" fill="none" aria-hidden="true">
  <g style="stroke:var(--accent)" stroke-opacity=".16"><circle cx="1000" cy="420" r="300"/><circle cx="1000" cy="420" r="460" stroke-opacity=".08"/><circle cx="1000" cy="420" r="640" stroke-opacity=".05"/><path d="M1000 120 L1000 720 M700 420 L1300 420" stroke-opacity=".05"/></g>
  <g stroke="#8a9a92" stroke-opacity=".28"><polyline points="0,180 345,265 295,465 470,560"/><polyline points="0,660 300,600 470,560"/><polyline points="1530,265 1560,330 1600,320"/><polyline points="1420,520 1530,265" stroke-opacity=".15"/></g>
  <g style="fill:var(--accent)"><circle cx="345" cy="265" r="2.5"/><circle cx="1530" cy="265" r="2.5"/><circle cx="470" cy="560" r="2"/></g>
  <g fill="#8a9a92" fill-opacity=".6"><circle cx="295" cy="465" r="2"/><circle cx="1560" cy="330" r="1.5"/></g>
  <g stroke="#8a9a92" stroke-opacity=".35"><path d="M312 345v18M303 354h18"/><path d="M915 120v18M906 129h18"/><path d="M1380 760v14M1373 767h14"/></g>
</svg>`;
function ensureFond() {
  if (!document.querySelector('.fond')) document.body.prepend(h('div', { class: 'fond', html: FOND_SVG }));
}

function hello() { const hr = new Date().getHours(); return hr >= 5 && hr < 18 ? 'Bonjour' : 'Bonsoir'; }

function renderLogin() {
  ensureFond();
  applyAmbiance();
  const app = document.getElementById('app');
  app.innerHTML = '';
  app.append(h('section', { class: 'login' }, h('div', { class: 'login-box' },
    h('h1', {}, 'Nouvelle-Aube'),
    h('p', {}, 'Connecte-toi avec Discord pour gérer le bot sur tes serveurs.'),
    h('button', { class: 'btn-discord', onclick: () => API.login() }, 'Se connecter avec Discord'))));
}

function renderSide() {
  const side = document.querySelector('.sidebar');
  if (!side) return;
  const u = me();
  const st = S.config?.studio || {};
  side.innerHTML = '';
  side.append(
    h('div', { class: 'marque' },
      okUrl(st.logo_url) ? pic(st.logo_url, 'logo', '') : h('span', { class: 'point' }),
      h('span', { class: 'nom' }, st.name || 'Nouvelle-Aube')),
    h('nav', { class: 'nav', 'aria-label': 'Menu' },
      h('div', { class: 'nav-groupe' }, 'Serveurs'),
      S.guilds.map((g) => h('button', { class: 'nav-item' + (g.guild_id === S.gid ? ' actif' : ''), onclick: () => pickGuild(g.guild_id) },
        h('span', { class: 'pastille', style: `background:${S.accents[g.guild_id] || '#2fd47a'}` }),
        h('span', { class: 'nom' }, g.name.replace(/^Nouvelle-Aube\s*·\s*/i, '') || g.name),
        g.bot_online === false ? h('span', { class: 'off' }, 'hors ligne') : null)),
      ...(C.BOT_INVITE_URL ? [h('a', { class: 'nav-item', href: C.BOT_INVITE_URL, target: '_blank', rel: 'noopener' }, h('span', { class: 'pastille', style: 'border:1px dashed var(--ink-3)' }), '+ Inviter le bot')] : []),
      S.guild ? h('div', { class: 'groupe-bot' },
        h('div', { class: 'nav-groupe' }, 'Le bot'),
        TABS.map(([k, l, i]) => h('button', { class: 'nav-item' + (S.tab === k ? ' actif' : ''), onclick: () => go(k) }, ico(i), h('span', { class: 'nom' }, l)))) : null),
    h('div', { class: 'moi' },
      u.avatar ? pic(u.avatar, 'avatar', '') : h('div', { class: 'avatar' }, (u.name[0] || '?').toUpperCase()),
      h('div', { class: 'moi-info' }, h('b', {}, u.name), h('span', {}, LIVE ? 'Connecté via Discord' : 'Mode démo')),
      h('button', { class: 'lien', onclick: () => API.logout().then(() => LIVE && renderLogin()), title: LIVE ? 'Déconnexion' : 'Remettre la démo à zéro', 'aria-label': LIVE ? 'Déconnexion' : 'Remettre la démo à zéro' }, ico('sortie'))));
}

function renderShell() {
  ensureFond();
  const app = document.getElementById('app');
  app.innerHTML = '';
  const bar = h('div', { class: 'savebar', role: 'region', 'aria-label': 'Enregistrement' },
    h('span', {}, 'Modifications non enregistrées'),
    h('button', { class: 'btn ghost', onclick: () => { S.config = merge(defaults(), JSON.parse(S.saved)); applyAmbiance(); renderShell(); touch(); } }, 'Annuler'),
    h('button', { class: 'btn primary', onclick: save }, 'Enregistrer'));
  app.append(h('div', { class: 'shell' }, h('aside', { class: 'sidebar' }), h('main', { class: 'main', id: 'main' })), bar);
  renderSide();
  renderMain();
  touch();
}

function entete() {
  const st = S.config.studio || {};
  const tab = TABS.find((t) => t[0] === S.tab) || TABS[0];
  const short = S.guild.name.replace(/^Nouvelle-Aube\s*·\s*/i, '');
  const left = S.tab === 'overview'
    ? h('div', {}, h('h2', { class: 'salut' }, `${st.greeting || hello()}, `, h('span', { class: 'accent' }, me().name)),
        h('div', { class: 'sous-titre' }, 'Voici où en est le bot sur ', h('b', {}, S.guild.name), '.'))
    : h('div', {}, h('h2', {}, tab[1]), h('div', { class: 'sous-titre' }, tab[3]));
  return h('header', { class: 'entete' }, left, h('span', { class: 'pill' }, `${short} · ${S.guild.bot_online === false ? 'bot hors ligne' : 'bot en ligne'}`));
}

function renderMain() {
  const main = document.getElementById('main');
  if (!main) return;
  main.innerHTML = '';
  if (!S.guild) {
    main.append(h('header', { class: 'entete' }, h('h2', { class: 'salut' }, `${hello()}, `, h('span', { class: 'accent' }, me().name))),
      card('Aucun serveur pour le moment', null,
        h('ol', {}, h('li', {}, 'invite le bot sur ton Discord Nouvelle-Aube ;'), h('li', {}, 'vérifie que tu as « Administrateur » ou « Gérer le serveur » ;'), h('li', {}, 'attends quelques secondes, puis recharge.')),
        h('button', { class: 'btn primary', onclick: start }, 'Recharger')));
    return;
  }
  const tabs = h('nav', { class: 'onglets', 'aria-label': 'Onglets' }, TABS.map(([k, l]) => h('button', { class: S.tab === k ? 'actif' : '', 'aria-current': S.tab === k ? 'page' : null, onclick: () => go(k) }, l)));
  const content = { overview: tabOverview, identity: tabIdentity, studio: tabStudio, welcome: tabWelcome, logs: tabLogs, tickets: tabTickets, roles: tabRoles, embeds: tabEmbeds, access: tabAccess }[S.tab]();
  main.append(
    !LIVE ? h('div', { class: 'bandeau' }, 'Mode démo : serveurs d’exemple, rien n’est envoyé sur Discord. Une fois en ligne avec Supabase, ce site pilote ton vrai bot.') : null,
    entete(), tabs, h('div', { class: 'content' }, [content].flat(Infinity).filter(Boolean)));
}

function go(tab) { S.tab = tab; renderSide(); renderMain(); window.scrollTo({ top: 0 }); }

async function pickGuild(gid) {
  if (gid === S.gid) return;
  if (isDirty() && !(await ask('Changer de serveur ?', 'Tu as des modifications non enregistrées sur ce serveur. Elles seront perdues.', 'Changer quand même'))) return;
  S.open.clear();
  await loadGuild(gid);
  renderShell();
}

window.addEventListener('beforeunload', (e) => { if (LIVE && isDirty()) { e.preventDefault(); e.returnValue = ''; } });

async function start() {
  await loadGuilds();
  if (S.gid) await loadGuild(S.gid);
  renderShell();
  watchGuilds();
}

// Vérifie régulièrement si le bot a été ajouté (ou retiré) sur un Discord
let watching = false;
function watchGuilds() {
  if (watching || !LIVE) return;
  watching = true;
  setInterval(async () => {
    if (document.hidden) return;
    const fresh = await API.guilds();
    const known = new Set(S.guilds.map((g) => g.guild_id));
    const added = fresh.filter((g) => !known.has(g.guild_id));
    const changed = added.length || fresh.length !== S.guilds.length || fresh.some((g) => g.bot_online !== S.guilds.find((x) => x.guild_id === g.guild_id)?.bot_online);
    if (!changed) return;
    S.guilds = fresh;
    if (!S.guild && fresh[0]) { await loadGuild(fresh[0].guild_id); renderShell(); } else renderSide();
    for (const g of added) toast(`Nouveau serveur : ${g.name} ✓`);
  }, 20000);
}

(async function boot() {
  S.session = await API.session();
  API.onAuth((session) => { const was = !!S.session; S.session = session; if (!was && session) start(); });
  if (S.session) start(); else renderLogin();
})();
}
