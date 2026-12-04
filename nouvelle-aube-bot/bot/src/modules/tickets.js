// Tickets : panneau (boutons ou menu), ouverture, prise en charge, fermeture + transcript
const {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder,
  ChannelType, PermissionFlagsBits, EmbedBuilder, MessageFlags,
} = require('discord.js');
const supabase = require('../supabase');
const store = require('../configStore');
const { vars, fill, buildMessage, publishOrEdit, fetchTextChannel, parseColor } = require('../util');
const { ticketLog } = require('./logs');

const EPH = { flags: MessageFlags.Ephemeral };

function panelMessage(guild) {
  const all = store.get(guild.id);
  const t = all.tickets;
  const types = (t.types || []).filter((x) => x.label).slice(0, 25);
  const rows = [];

  if (t.panel.style === 'select' || types.length > 5) {
    const menu = new StringSelectMenuBuilder()
      .setCustomId('na:t:select')
      .setPlaceholder('Choisis le type de ticket…')
      .addOptions(
        types.map((x) => {
          const o = { label: x.label.slice(0, 100), value: x.id };
          if (x.description) o.description = x.description.slice(0, 100);
          if (x.emoji) o.emoji = x.emoji;
          return o;
        })
      );
    rows.push(new ActionRowBuilder().addComponents(menu));
  } else {
    const row = new ActionRowBuilder();
    for (const x of types) {
      const b = new ButtonBuilder().setCustomId(`na:t:open:${x.id}`).setLabel(x.label.slice(0, 80)).setStyle(ButtonStyle.Secondary);
      if (x.emoji) b.setEmoji(x.emoji);
      row.addComponents(b);
    }
    if (row.components.length) rows.push(row);
  }
  if (!rows.length) throw new Error('Ajoute au moins un type de ticket');
  return buildMessage(t.panel, vars(null, guild), rows, all.identity?.accent);
}

async function openTicket(interaction, typeId) {
  const guild = interaction.guild;
  const t = store.get(guild.id).tickets;
  if (!t.enabled) return interaction.reply({ content: 'Les tickets sont désactivés.', ...EPH });
  const type = (t.types || []).find((x) => x.id === typeId) || t.types?.[0];
  if (!type) return interaction.reply({ content: 'Type de ticket introuvable.', ...EPH });

  await interaction.deferReply(EPH);

  const { data: open } = await supabase
    .from('tickets').select('id, channel_id')
    .eq('guild_id', guild.id).eq('user_id', interaction.user.id).eq('status', 'open');
  const stillOpen = (open || []).filter((x) => guild.channels.cache.has(x.channel_id));
  if (stillOpen.length >= (t.max_per_user || 1)) {
    return interaction.editReply(`Tu as déjà un ticket ouvert : <#${stillOpen[0].channel_id}>`);
  }

  const staff = [...new Set([...(t.staff_roles || []), ...(type.staff_roles || [])])].filter((id) => guild.roles.cache.has(id));
  const parent = type.category_id || t.category_id || null;
  const v = { ...vars(interaction.member, guild), '{type}': type.label };
  const name = fill(t.name_format || 'ticket-{username}', v)
    .toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9-_]/g, '-').replace(/-+/g, '-').slice(0, 90) || 'ticket';

  const allow = [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.AttachFiles, PermissionFlagsBits.EmbedLinks];
  const channel = await guild.channels.create({
    name,
    type: ChannelType.GuildText,
    parent: parent && guild.channels.cache.get(parent)?.type === ChannelType.GuildCategory ? parent : null,
    topic: `Ticket de ${interaction.user.tag} — ${type.label}`,
    permissionOverwrites: [
      { id: guild.id, deny: [PermissionFlagsBits.ViewChannel] },
      { id: interaction.user.id, allow },
      { id: guild.members.me.id, allow: [...allow, PermissionFlagsBits.ManageChannels] },
      ...staff.map((id) => ({ id, allow })),
    ],
  });

  const { data: row } = await supabase.from('tickets').insert({
    guild_id: guild.id,
    channel_id: channel.id,
    user_id: interaction.user.id,
    username: interaction.user.globalName || interaction.user.username,
    type_id: type.id,
    type_label: type.label,
  }).select('id').single();

  const embed = new EmbedBuilder()
    .setColor(parseColor(store.get(guild.id).identity?.accent || '#2f6b4f'))
    .setTitle(`${type.emoji ? type.emoji + ' ' : ''}${type.label}`)
    .setDescription(fill(t.open_message, v).slice(0, 4000) || 'Ticket ouvert.')
    .setFooter({ text: `Ticket n°${row?.id ?? '?'}` });

  const buttons = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('na:t:claim').setLabel('Prendre en charge').setEmoji('🙋').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId('na:t:close').setLabel('Fermer').setEmoji('🔒').setStyle(ButtonStyle.Danger)
  );

  await channel.send({
    content: `${interaction.user} ${staff.map((id) => `<@&${id}>`).join(' ')}`,
    embeds: [embed],
    components: [buttons],
    allowedMentions: { users: [interaction.user.id], roles: staff },
  });

  ticketLog(guild, new EmbedBuilder().setColor(0x3f8f5f).setTitle('🎫 Ticket ouvert').setDescription(`${interaction.user} — **${type.label}** — ${channel}`));
  await interaction.editReply(`Ton ticket est ouvert : ${channel}`);
}

function isStaff(member, t) {
  return (
    member.permissions.has(PermissionFlagsBits.ManageChannels) ||
    member.roles.cache.some((r) => (t.staff_roles || []).includes(r.id) || (t.types || []).some((x) => (x.staff_roles || []).includes(r.id)))
  );
}

async function claim(interaction) {
  const t = store.get(interaction.guild.id).tickets;
  if (!isStaff(interaction.member, t)) return interaction.reply({ content: 'Réservé au staff.', ...EPH });
  await supabase.from('tickets').update({ claimed_by: interaction.user.id }).eq('channel_id', interaction.channelId).eq('status', 'open');
  await interaction.reply({ content: `🙋 ${interaction.user} prend en charge ce ticket.` });
}

async function askClose(interaction) {
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('na:t:confirm').setLabel('Confirmer la fermeture').setStyle(ButtonStyle.Danger),
    new ButtonBuilder().setCustomId('na:t:cancel').setLabel('Annuler').setStyle(ButtonStyle.Secondary)
  );
  await interaction.reply({ content: 'Fermer ce ticket ?', components: [row], ...EPH });
}

async function buildTranscript(channel) {
  const all = [];
  let before;
  for (let i = 0; i < 10; i++) {
    const batch = await channel.messages.fetch({ limit: 100, before }).catch(() => null);
    if (!batch || !batch.size) break;
    all.push(...batch.values());
    before = batch.last().id;
    if (batch.size < 100) break;
  }
  return all
    .reverse()
    .map((m) => {
      const d = new Date(m.createdTimestamp).toLocaleString('fr-BE', { timeZone: 'Europe/Brussels' });
      const extra = [
        ...m.embeds.map((e) => `[embed] ${e.title || ''} ${e.description || ''}`.trim()),
        ...m.attachments.map((a) => `[fichier] ${a.url}`),
      ];
      return `[${d}] ${m.author.tag} : ${m.content}${extra.length ? '\n   ' + extra.join('\n   ') : ''}`;
    })
    .join('\n');
}

async function close(interaction) {
  const channel = interaction.channel;
  const { data: ticket } = await supabase.from('tickets').select('*').eq('channel_id', channel.id).eq('status', 'open').maybeSingle();
  await interaction.update({ content: '🔒 Fermeture du ticket dans 5 secondes…', components: [] });

  const transcript = await buildTranscript(channel);
  await supabase.from('tickets').update({
    status: 'closed',
    closed_by: interaction.user.id,
    closed_at: new Date().toISOString(),
    transcript: transcript.slice(0, 500_000),
  }).eq('channel_id', channel.id).eq('status', 'open');

  ticketLog(
    interaction.guild,
    new EmbedBuilder()
      .setColor(0xb5483b)
      .setTitle('🔒 Ticket fermé')
      .setDescription(`#${channel.name}${ticket ? ` — ouvert par <@${ticket.user_id}> (${ticket.type_label})` : ''}\nFermé par ${interaction.user}`),
    transcript
  );

  setTimeout(() => channel.delete('Ticket fermé').catch(() => {}), 5000);
}

function register(client) {
  client.on('interactionCreate', async (i) => {
    try {
      if (i.isButton()) {
        if (i.customId.startsWith('na:t:open:')) return openTicket(i, i.customId.slice('na:t:open:'.length));
        if (i.customId === 'na:t:claim') return claim(i);
        if (i.customId === 'na:t:close') return askClose(i);
        if (i.customId === 'na:t:confirm') return close(i);
        if (i.customId === 'na:t:cancel') return i.update({ content: 'Fermeture annulée.', components: [] });
      }
      if (i.isStringSelectMenu() && i.customId === 'na:t:select') return openTicket(i, i.values[0]);
    } catch (e) {
      console.error('[tickets]', e);
      const msg = { content: `❌ Erreur : ${e.message}`, ...EPH };
      if (i.deferred || i.replied) i.editReply(msg).catch(() => {});
      else i.reply(msg).catch(() => {});
    }
  });
}

// Publie ou met à jour le panneau (appelé depuis le site)
async function publishPanel(guild) {
  const t = store.get(guild.id).tickets;
  const ch = await fetchTextChannel(guild, t.panel.channel_id);
  if (!ch) throw new Error('Choisis un salon pour le panneau de tickets');
  const res = await publishOrEdit(ch, t.panel.message_id, await panelMessage(guild));
  if (res.new_id) await store.patch(guild.id, (c) => { c.tickets.panel.message_id = res.new_id; });
  return res;
}

module.exports = { register, publishPanel };
