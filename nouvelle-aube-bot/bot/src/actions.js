// Exécute les actions demandées depuis le site (publier, tester…)
const supabase = require('./supabase');
const store = require('./configStore');
const tickets = require('./modules/tickets');
const roles = require('./modules/roles');
const welcome = require('./modules/welcome');
const { buildMessage, isEmptyMessage, publishOrEdit, vars, fetchTextChannel } = require('./util');

async function publishEmbed(guild, embedId) {
  const item = (store.get(guild.id).embeds || []).find((e) => e.id === embedId);
  if (!item) throw new Error('Embed introuvable (enregistre avant de publier)');
  const ch = await fetchTextChannel(guild, item.channel_id);
  if (!ch) throw new Error('Choisis un salon pour cet embed');
  const msg = await buildMessage(item, vars(null, guild), [], store.get(guild.id).identity?.accent);
  if (isEmptyMessage(msg)) throw new Error('Le message est vide');
  const res = await publishOrEdit(ch, item.message_id, msg);
  if (res.new_id) await store.patch(guild.id, (c) => {
    const e = c.embeds.find((x) => x.id === embedId);
    if (e) e.message_id = res.new_id;
  });
  return res;
}

// Identité du bot propre à ce serveur : pseudo, avatar, bannière, bio
async function applyIdentity(guild) {
  const id = store.get(guild.id).identity || {};
  const isUrl = (u) => /^https?:\/\//i.test(u || '');
  const edit = { nick: id.nickname || null, reason: 'Identité Nouvelle-Aube (site)' };
  if (isUrl(id.avatar_url)) edit.avatar = id.avatar_url;
  else if (id.avatar_url === '') edit.avatar = null;
  if (isUrl(id.banner_url)) edit.banner = id.banner_url;
  else if (id.banner_url === '') edit.banner = null;
  edit.bio = id.bio || null;
  try {
    await guild.members.editMe(edit);
  } catch (e) {
    // Si l'avatar / la bannière par serveur ne passe pas, on applique au moins le pseudo
    await guild.members.me.setNickname(id.nickname || null).catch(() => {});
    throw new Error(`Pseudo appliqué, mais pas l'avatar/la bannière/la bio : ${e.message}`);
  }
  return { ok: true };
}

async function run(client, action) {
  // Verrouille l'action pour ne pas l'exécuter deux fois
  const { data: locked } = await supabase
    .from('bot_actions').update({ status: 'processing' })
    .eq('id', action.id).eq('status', 'pending').select('id');
  if (!locked?.length) return;

  // Recharge la config la plus récente avant d'agir
  const { data: row } = await supabase.from('guild_configs').select('config').eq('guild_id', action.guild_id).maybeSingle();
  if (row) store.set(action.guild_id, row.config);

  const guild = client.guilds.cache.get(action.guild_id);
  let result = null;
  let error = null;
  try {
    if (!guild) throw new Error("Le bot n'est pas sur ce serveur");
    const p = action.payload || {};
    switch (action.type) {
      case 'publish_embed':
        result = await publishEmbed(guild, p.id);
        break;
      case 'publish_ticket_panel':
        result = await tickets.publishPanel(guild);
        break;
      case 'publish_role_panel':
        result = await roles.publishPanel(guild, p.id);
        break;
      case 'apply_identity':
        result = await applyIdentity(guild);
        break;
      case 'test_welcome':
      case 'test_goodbye': {
        const member = (p.user_id && (await guild.members.fetch(p.user_id).catch(() => null))) || guild.members.me;
        if (action.type === 'test_welcome') await welcome.sendWelcome(member, { test: true });
        else await welcome.sendGoodbye(member, { test: true });
        result = { ok: true };
        break;
      }
      default:
        throw new Error(`Action inconnue : ${action.type}`);
    }
  } catch (e) {
    error = e.message || String(e);
    console.error(`[action ${action.id}]`, error);
  }

  await supabase.from('bot_actions').update({
    status: error ? 'error' : 'done',
    result,
    error,
    done_at: new Date().toISOString(),
  }).eq('id', action.id);
}

async function processPending(client) {
  const { data } = await supabase.from('bot_actions').select('*').eq('status', 'pending').order('id').limit(20);
  for (const a of data || []) await run(client, a);
}

function register(client) {
  supabase
    .channel('bot_actions_insert')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'bot_actions' }, (payload) => run(client, payload.new))
    .subscribe((status) => console.log('[actions] temps réel :', status));

  processPending(client);
  setInterval(() => processPending(client), 10_000);
}

module.exports = { register };
