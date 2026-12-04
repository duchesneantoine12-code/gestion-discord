// Garde en mémoire la config de chaque serveur et la met à jour en direct
// dès que le site enregistre une modification (Supabase Realtime).
const supabase = require('./supabase');
const { defaults, merge } = require('./defaults');

const cache = new Map(); // guild_id -> config complète
const listeners = new Set();

function get(guildId) {
  return cache.get(guildId) || defaults();
}

function onChange(fn) {
  listeners.add(fn);
}

function set(guildId, raw) {
  const cfg = merge(defaults(), raw || {});
  cache.set(guildId, cfg);
  for (const fn of listeners) {
    try { fn(guildId, cfg); } catch (e) { console.error('[config] listener', e); }
  }
}

async function loadAll() {
  const { data, error } = await supabase.from('guild_configs').select('guild_id, config');
  if (error) return console.error('[config] chargement :', error.message);
  for (const row of data) set(row.guild_id, row.config);
  console.log(`[config] ${data.length} config(s) chargée(s)`);
}

// Crée la ligne de config si le serveur n'en a pas encore
async function ensure(guildId) {
  const { data } = await supabase.from('guild_configs').select('guild_id').eq('guild_id', guildId).maybeSingle();
  if (!data) {
    const cfg = defaults();
    const { error } = await supabase.from('guild_configs').insert({ guild_id: guildId, config: cfg });
    if (error) console.error('[config] création', guildId, error.message);
    set(guildId, cfg);
  }
}

// Écrit un morceau de config depuis le bot (ex : message_id d'un panneau publié)
async function patch(guildId, mutator) {
  const cfg = structuredClone(get(guildId));
  mutator(cfg);
  set(guildId, cfg);
  const { error } = await supabase
    .from('guild_configs')
    .update({ config: cfg, updated_at: new Date().toISOString(), updated_by: 'bot' })
    .eq('guild_id', guildId);
  if (error) console.error('[config] patch', error.message);
}

function subscribe() {
  supabase
    .channel('guild_configs_changes')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'guild_configs' }, (payload) => {
      const row = payload.new;
      if (row && row.guild_id) {
        set(row.guild_id, row.config);
        console.log(`[config] mise à jour reçue pour ${row.guild_id}`);
      }
    })
    .subscribe((status) => console.log('[config] temps réel :', status));

  // Filet de sécurité si le temps réel décroche
  setInterval(loadAll, 60_000);
}

module.exports = { get, set, ensure, patch, loadAll, subscribe, onChange };
