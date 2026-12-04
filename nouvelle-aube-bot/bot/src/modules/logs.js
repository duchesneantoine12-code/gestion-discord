// Logs du serveur : messages, membres, rôles, salons, vocal, modération
const { EmbedBuilder, AuditLogEvent, AttachmentBuilder } = require('discord.js');
const store = require('../configStore');
const { fetchTextChannel } = require('../util');

const COLORS = { red: 0xb5483b, green: 0x3f8f5f, orange: 0xc98a2b, blue: 0x3b6fb5, grey: 0x6b7069 };

async function send(guild, category, event, embed, files) {
  const cfg = store.get(guild.id).logs;
  if (!cfg.enabled || cfg.events?.[event] === false) return;
  const ch = await fetchTextChannel(guild, cfg.channels?.[category]);
  if (!ch) return;
  embed.setTimestamp();
  await ch.send({ embeds: [embed], files: files || [], allowedMentions: { parse: [] } }).catch(() => {});
}

const ignored = (guild, channelId) => (store.get(guild.id).logs.ignored_channels || []).includes(channelId);
const cut = (s, n = 1000) => (s && s.length > n ? s.slice(0, n) + '…' : s || '*vide*');
const who = (u) => (u ? `<@${u.id}> (${u.globalName || u.username})` : 'inconnu');

async function executor(guild, type, targetId) {
  const logs = await guild.fetchAuditLogs({ type, limit: 5 }).catch(() => null);
  const entry = logs?.entries.find((e) => (!targetId || e.target?.id === targetId) && Date.now() - e.createdTimestamp < 10_000);
  return entry?.executor || null;
}

function register(client) {
  // ---- Messages
  client.on('messageDelete', async (m) => {
    if (!m.guild || m.author?.bot || ignored(m.guild, m.channelId)) return;
    const e = new EmbedBuilder()
      .setColor(COLORS.red)
      .setTitle('🗑️ Message supprimé')
      .addFields(
        { name: 'Auteur', value: who(m.author), inline: true },
        { name: 'Salon', value: `<#${m.channelId}>`, inline: true },
        { name: 'Contenu', value: cut(m.content) }
      );
    if (m.attachments?.size) e.addFields({ name: 'Pièces jointes', value: m.attachments.map((a) => a.name).join(', ').slice(0, 1000) });
    send(m.guild, 'messages', 'message_delete', e);
  });

  client.on('messageUpdate', async (o, n) => {
    if (!n.guild || n.author?.bot || ignored(n.guild, n.channelId)) return;
    if (o.content === n.content) return;
    const e = new EmbedBuilder()
      .setColor(COLORS.orange)
      .setTitle('✏️ Message modifié')
      .setURL(n.url)
      .addFields(
        { name: 'Auteur', value: who(n.author), inline: true },
        { name: 'Salon', value: `<#${n.channelId}>`, inline: true },
        { name: 'Avant', value: cut(o.content) },
        { name: 'Après', value: cut(n.content) }
      );
    send(n.guild, 'messages', 'message_edit', e);
  });

  // ---- Membres
  client.on('guildMemberAdd', (m) => {
    const age = Math.floor((Date.now() - m.user.createdTimestamp) / 86_400_000);
    const e = new EmbedBuilder()
      .setColor(COLORS.green)
      .setTitle('📥 Arrivée')
      .setThumbnail(m.user.displayAvatarURL())
      .setDescription(`${who(m.user)}\nCompte créé il y a **${age} jour(s)**${age < 7 ? ' ⚠️' : ''}`)
      .setFooter({ text: `ID : ${m.id}` });
    send(m.guild, 'members', 'member_join', e);
  });

  client.on('guildMemberRemove', async (m) => {
    const kicker = await executor(m.guild, AuditLogEvent.MemberKick, m.id);
    const e = new EmbedBuilder()
      .setColor(kicker ? COLORS.red : COLORS.grey)
      .setTitle(kicker ? '👢 Expulsion' : '📤 Départ')
      .setThumbnail(m.user.displayAvatarURL())
      .setDescription(`${who(m.user)}${kicker ? `\nPar ${who(kicker)}` : ''}`)
      .addFields({ name: 'Rôles', value: cut(m.roles.cache.filter((r) => r.id !== m.guild.id).map((r) => r.name).join(', ')) })
      .setFooter({ text: `ID : ${m.id}` });
    send(m.guild, kicker ? 'moderation' : 'members', kicker ? 'ban' : 'member_leave', e);
  });

  client.on('guildMemberUpdate', async (o, n) => {
    const added = n.roles.cache.filter((r) => !o.roles.cache.has(r.id));
    const removed = o.roles.cache.filter((r) => !n.roles.cache.has(r.id));
    if (added.size || removed.size) {
      const by = await executor(n.guild, AuditLogEvent.MemberRoleUpdate, n.id);
      const e = new EmbedBuilder().setColor(COLORS.blue).setTitle('🎭 Rôles modifiés').setDescription(who(n.user));
      if (added.size) e.addFields({ name: 'Ajouté', value: added.map((r) => `<@&${r.id}>`).join(' ') });
      if (removed.size) e.addFields({ name: 'Retiré', value: removed.map((r) => `<@&${r.id}>`).join(' ') });
      if (by) e.addFields({ name: 'Par', value: who(by) });
      send(n.guild, 'roles', 'member_roles', e);
    }
    if (o.nickname !== n.nickname) {
      const e = new EmbedBuilder()
        .setColor(COLORS.blue)
        .setTitle('🏷️ Pseudo modifié')
        .setDescription(who(n.user))
        .addFields({ name: 'Avant', value: o.nickname || '*aucun*', inline: true }, { name: 'Après', value: n.nickname || '*aucun*', inline: true });
      send(n.guild, 'members', 'member_nickname', e);
    }
  });

  // ---- Modération
  client.on('guildBanAdd', async (ban) => {
    const by = await executor(ban.guild, AuditLogEvent.MemberBanAdd, ban.user.id);
    const e = new EmbedBuilder()
      .setColor(COLORS.red)
      .setTitle('🔨 Bannissement')
      .setDescription(who(ban.user))
      .addFields({ name: 'Raison', value: ban.reason || '*non précisée*' });
    if (by) e.addFields({ name: 'Par', value: who(by) });
    send(ban.guild, 'moderation', 'ban', e);
  });
  client.on('guildBanRemove', async (ban) => {
    const by = await executor(ban.guild, AuditLogEvent.MemberBanRemove, ban.user.id);
    const e = new EmbedBuilder().setColor(COLORS.green).setTitle('🕊️ Débannissement').setDescription(who(ban.user));
    if (by) e.addFields({ name: 'Par', value: who(by) });
    send(ban.guild, 'moderation', 'ban', e);
  });

  // ---- Salons & rôles
  client.on('channelCreate', (c) => {
    if (!c.guild) return;
    send(c.guild, 'channels', 'channel_create', new EmbedBuilder().setColor(COLORS.green).setTitle('➕ Salon créé').setDescription(`<#${c.id}> (${c.name})`));
  });
  client.on('channelDelete', (c) => {
    if (!c.guild) return;
    send(c.guild, 'channels', 'channel_delete', new EmbedBuilder().setColor(COLORS.red).setTitle('➖ Salon supprimé').setDescription(`#${c.name}`));
  });
  client.on('roleCreate', (r) => send(r.guild, 'roles', 'role_create', new EmbedBuilder().setColor(COLORS.green).setTitle('➕ Rôle créé').setDescription(`<@&${r.id}> (${r.name})`)));
  client.on('roleDelete', (r) => send(r.guild, 'roles', 'role_delete', new EmbedBuilder().setColor(COLORS.red).setTitle('➖ Rôle supprimé').setDescription(r.name)));

  // ---- Vocal
  client.on('voiceStateUpdate', (o, n) => {
    const member = n.member || o.member;
    if (!member || member.user.bot || o.channelId === n.channelId) return;
    let text;
    if (!o.channelId) text = `🔊 ${who(member.user)} a rejoint <#${n.channelId}>`;
    else if (!n.channelId) text = `🔇 ${who(member.user)} a quitté <#${o.channelId}>`;
    else text = `🔁 ${who(member.user)} : <#${o.channelId}> → <#${n.channelId}>`;
    send(n.guild, 'voice', 'voice', new EmbedBuilder().setColor(COLORS.grey).setDescription(text));
  });
}

// Utilisé par le module tickets
async function ticketLog(guild, embed, transcript) {
  const cfg = store.get(guild.id);
  const id = cfg.logs.channels?.tickets;
  const ch = await fetchTextChannel(guild, id);
  if (!ch) return;
  const files = transcript ? [new AttachmentBuilder(Buffer.from(transcript, 'utf8'), { name: 'transcript.txt' })] : [];
  await ch.send({ embeds: [embed.setTimestamp()], files, allowedMentions: { parse: [] } }).catch(() => {});
}

module.exports = { register, ticketLog };
