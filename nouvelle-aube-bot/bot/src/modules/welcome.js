// Messages d'arrivée / départ + rôles automatiques + MP de bienvenue
const store = require('../configStore');
const { vars, buildMessage, isEmptyMessage, fetchTextChannel, fill } = require('../util');

async function sendWelcome(member, { test = false } = {}) {
  const all = store.get(member.guild.id);
  const cfg = all.welcome;
  if (!cfg.enabled && !test) return;
  const v = vars(member, member.guild);

  const ch = await fetchTextChannel(member.guild, cfg.channel_id);
  if (ch) {
    const msg = await buildMessage(cfg, v, [], all.identity?.accent);
    if (!isEmptyMessage(msg)) await ch.send(msg);
  } else if (test) {
    throw new Error("Aucun salon d'accueil valide choisi");
  }

  if (!test && cfg.autoroles?.length) {
    const roles = cfg.autoroles.filter((id) => member.guild.roles.cache.has(id));
    if (roles.length) await member.roles.add(roles, 'Rôle automatique (Nouvelle-Aube)').catch((e) => console.error('[welcome] autorole', e.message));
  }

  if (cfg.dm?.enabled && cfg.dm.content) {
    await member.send({ content: fill(cfg.dm.content, v).slice(0, 2000) }).catch(() => {});
  }
}

async function sendGoodbye(member, { test = false } = {}) {
  const all = store.get(member.guild.id);
  const cfg = all.goodbye;
  if (!cfg.enabled && !test) return;
  const ch = await fetchTextChannel(member.guild, cfg.channel_id);
  if (!ch) {
    if (test) throw new Error('Aucun salon de départ valide choisi');
    return;
  }
  const msg = await buildMessage(cfg, vars(member, member.guild), [], all.identity?.accent);
  if (!isEmptyMessage(msg)) await ch.send(msg);
}

function register(client) {
  client.on('guildMemberAdd', (m) => sendWelcome(m).catch((e) => console.error('[welcome]', e.message)));
  client.on('guildMemberRemove', (m) => sendGoodbye(m).catch((e) => console.error('[goodbye]', e.message)));
}

module.exports = { register, sendWelcome, sendGoodbye };
