// Envoie au site la liste des salons / rôles de chaque serveur
// et la liste des personnes autorisées à le gérer.
const { PermissionFlagsBits, ChannelType } = require('discord.js');
const supabase = require('./supabase');
const store = require('./configStore');

const timers = new Map();

async function syncGuild(guild) {
  const channels = guild.channels.cache
    .filter((c) => [ChannelType.GuildText, ChannelType.GuildAnnouncement, ChannelType.GuildCategory, ChannelType.GuildVoice, ChannelType.GuildForum].includes(c.type))
    .map((c) => ({ id: c.id, name: c.name, type: c.type, parent_id: c.parentId, position: c.rawPosition }))
    .sort((a, b) => a.position - b.position);

  const roles = guild.roles.cache
    .filter((r) => r.id !== guild.id)
    .map((r) => ({ id: r.id, name: r.name, color: r.hexColor, position: r.position, managed: r.managed }))
    .sort((a, b) => b.position - a.position);

  const { error } = await supabase.from('guilds').upsert({
    guild_id: guild.id,
    name: guild.name,
    icon: guild.iconURL({ size: 128 }) || null,
    member_count: guild.memberCount,
    channels,
    roles,
    bot_online: true,
    updated_at: new Date().toISOString(),
  });
  if (error) console.error('[sync] guild', guild.name, error.message);
}

async function syncAdmins(guild) {
  const cfg = store.get(guild.id);
  const dashRoles = new Set(cfg.dashboard_roles || []);
  const members = await guild.members.fetch().catch(() => guild.members.cache);

  const admins = new Map();
  for (const m of members.values()) {
    if (m.user.bot) continue;
    const ok =
      m.id === guild.ownerId ||
      m.permissions.has(PermissionFlagsBits.Administrator) ||
      m.permissions.has(PermissionFlagsBits.ManageGuild) ||
      m.roles.cache.some((r) => dashRoles.has(r.id));
    if (ok) admins.set(m.id, m.user.globalName || m.user.username);
  }
  if (process.env.OWNER_DISCORD_ID) admins.set(process.env.OWNER_DISCORD_ID, 'owner');

  const rows = [...admins].map(([discord_id, username]) => ({ guild_id: guild.id, discord_id, username }));
  await supabase.from('guild_admins').delete().eq('guild_id', guild.id);
  if (rows.length) {
    const { error } = await supabase.from('guild_admins').insert(rows);
    if (error) console.error('[sync] admins', guild.name, error.message);
  }
}

// Regroupe les événements rapprochés (ex : 10 rôles modifiés d'un coup)
function schedule(guild, what = 'all') {
  const key = `${guild.id}:${what}`;
  clearTimeout(timers.get(key));
  timers.set(
    key,
    setTimeout(() => {
      timers.delete(key);
      if (what === 'all' || what === 'guild') syncGuild(guild);
      if (what === 'all' || what === 'admins') syncAdmins(guild);
    }, 3000)
  );
}

async function syncAll(client) {
  for (const guild of client.guilds.cache.values()) {
    // L'ordre compte : la fiche du serveur doit exister avant sa config (clé étrangère)
    await syncGuild(guild);
    await store.ensure(guild.id).catch(() => {});
    await syncAdmins(guild);
  }
  console.log(`[sync] ${client.guilds.cache.size} serveur(s) synchronisé(s)`);
}

function register(client) {
  client.on('channelCreate', (c) => c.guild && schedule(c.guild, 'guild'));
  client.on('channelDelete', (c) => c.guild && schedule(c.guild, 'guild'));
  client.on('channelUpdate', (_o, c) => c.guild && schedule(c.guild, 'guild'));
  client.on('roleCreate', (r) => schedule(r.guild, 'all'));
  client.on('roleDelete', (r) => schedule(r.guild, 'all'));
  client.on('roleUpdate', (_o, r) => schedule(r.guild, 'all'));
  client.on('guildUpdate', (_o, g) => schedule(g, 'guild'));
  client.on('guildMemberUpdate', (o, n) => {
    if (o.roles.cache.size !== n.roles.cache.size) schedule(n.guild, 'admins');
  });
  // Le bot vient d'être ajouté sur un Discord : il apparaît tout de suite sur le site
  client.on('guildCreate', async (g) => {
    console.log(`[sync] ajouté sur un nouveau serveur : ${g.name}`);
    await syncGuild(g);
    await store.ensure(g.id).catch((e) => console.error('[sync] config', e.message));
    await syncAdmins(g);
  });
  client.on('guildDelete', async (g) => {
    console.log(`[sync] retiré du serveur : ${g.name}`);
    await supabase.from('guilds').update({ bot_online: false }).eq('guild_id', g.id);
  });

  // Quand on change les « rôles qui ont accès au site », on recalcule
  const lastDash = new Map();
  store.onChange((guildId, cfg) => {
    const sig = JSON.stringify(cfg.dashboard_roles || []);
    if (lastDash.has(guildId) && lastDash.get(guildId) === sig) return;
    const first = !lastDash.has(guildId);
    lastDash.set(guildId, sig);
    if (first) return;
    const g = client.guilds.cache.get(guildId);
    if (g) schedule(g, 'admins');
  });

  // Rafraîchissement complet toutes les 10 minutes
  setInterval(() => syncAll(client), 10 * 60_000);
}

module.exports = { register, syncAll, syncGuild, syncAdmins };
