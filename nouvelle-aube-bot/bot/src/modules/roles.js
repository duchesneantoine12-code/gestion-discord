// Panneaux de rôles : boutons ou menu déroulant, mode « un seul rôle » possible
const { ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder, MessageFlags } = require('discord.js');
const store = require('../configStore');
const { buildMessage, publishOrEdit, vars, fetchTextChannel } = require('../util');

const EPH = { flags: MessageFlags.Ephemeral };
const STYLES = { primary: ButtonStyle.Primary, secondary: ButtonStyle.Secondary, success: ButtonStyle.Success, danger: ButtonStyle.Danger };

function panelMessage(guild, panel) {
  const roles = (panel.roles || []).filter((r) => r.role_id && guild.roles.cache.has(r.role_id)).slice(0, 25);
  if (!roles.length) throw new Error('Ajoute au moins un rôle valide au panneau');
  const rows = [];

  if (panel.style === 'select') {
    const menu = new StringSelectMenuBuilder()
      .setCustomId(`na:r:sel:${panel.id}`)
      .setPlaceholder(panel.placeholder || 'Choisis tes rôles…')
      .setMinValues(0)
      .setMaxValues(panel.unique ? 1 : roles.length)
      .addOptions(
        roles.map((r) => {
          const o = { label: (r.label || guild.roles.cache.get(r.role_id).name).slice(0, 100), value: r.role_id };
          if (r.description) o.description = r.description.slice(0, 100);
          if (r.emoji) o.emoji = r.emoji;
          return o;
        })
      );
    rows.push(new ActionRowBuilder().addComponents(menu));
  } else {
    for (let i = 0; i < roles.length; i += 5) {
      const row = new ActionRowBuilder();
      for (const r of roles.slice(i, i + 5)) {
        const b = new ButtonBuilder()
          .setCustomId(`na:r:btn:${panel.id}:${r.role_id}`)
          .setLabel((r.label || guild.roles.cache.get(r.role_id).name).slice(0, 80))
          .setStyle(STYLES[r.button_style] || ButtonStyle.Secondary);
        if (r.emoji) b.setEmoji(r.emoji);
        row.addComponents(b);
      }
      rows.push(row);
    }
  }
  return buildMessage(panel, vars(null, guild), rows, store.get(guild.id).identity?.accent);
}

function findPanel(guildId, id) {
  return (store.get(guildId).role_panels || []).find((p) => p.id === id);
}

async function onButton(i, panelId, roleId) {
  const panel = findPanel(i.guild.id, panelId);
  if (!panel || !(panel.roles || []).some((r) => r.role_id === roleId)) {
    return i.reply({ content: "Ce rôle n'est plus disponible.", ...EPH });
  }
  const member = i.member;
  if (member.roles.cache.has(roleId)) {
    await member.roles.remove(roleId, 'Panneau de rôles');
    return i.reply({ content: `➖ Rôle <@&${roleId}> retiré.`, ...EPH });
  }
  if (panel.unique) {
    const others = panel.roles.map((r) => r.role_id).filter((id) => id !== roleId && member.roles.cache.has(id));
    if (others.length) await member.roles.remove(others, 'Panneau de rôles (unique)');
  }
  await member.roles.add(roleId, 'Panneau de rôles');
  return i.reply({ content: `➕ Rôle <@&${roleId}> ajouté.`, ...EPH });
}

async function onSelect(i, panelId) {
  const panel = findPanel(i.guild.id, panelId);
  if (!panel) return i.reply({ content: "Ce panneau n'existe plus.", ...EPH });
  const all = panel.roles.map((r) => r.role_id).filter((id) => i.guild.roles.cache.has(id));
  const chosen = new Set(i.values);
  const toAdd = all.filter((id) => chosen.has(id) && !i.member.roles.cache.has(id));
  const toRemove = all.filter((id) => !chosen.has(id) && i.member.roles.cache.has(id));
  if (toRemove.length) await i.member.roles.remove(toRemove, 'Panneau de rôles');
  if (toAdd.length) await i.member.roles.add(toAdd, 'Panneau de rôles');
  const parts = [];
  if (toAdd.length) parts.push(`➕ ${toAdd.map((id) => `<@&${id}>`).join(' ')}`);
  if (toRemove.length) parts.push(`➖ ${toRemove.map((id) => `<@&${id}>`).join(' ')}`);
  return i.reply({ content: parts.join('\n') || 'Aucun changement.', ...EPH });
}

function register(client) {
  client.on('interactionCreate', async (i) => {
    try {
      if (i.isButton() && i.customId.startsWith('na:r:btn:')) {
        const [, , , panelId, roleId] = i.customId.split(':');
        return await onButton(i, panelId, roleId);
      }
      if (i.isStringSelectMenu() && i.customId.startsWith('na:r:sel:')) {
        return await onSelect(i, i.customId.split(':')[3]);
      }
    } catch (e) {
      console.error('[roles]', e.message);
      const msg = { content: "❌ Je n'ai pas pu changer ton rôle (mon rôle doit être au-dessus de celui-ci dans la liste).", ...EPH };
      if (i.replied || i.deferred) i.followUp(msg).catch(() => {});
      else i.reply(msg).catch(() => {});
    }
  });
}

async function publishPanel(guild, panelId) {
  const panel = findPanel(guild.id, panelId);
  if (!panel) throw new Error('Panneau introuvable (enregistre avant de publier)');
  const ch = await fetchTextChannel(guild, panel.channel_id);
  if (!ch) throw new Error('Choisis un salon pour ce panneau');
  const res = await publishOrEdit(ch, panel.message_id, await panelMessage(guild, panel));
  if (res.new_id) await store.patch(guild.id, (c) => {
    const p = c.role_panels.find((x) => x.id === panelId);
    if (p) p.message_id = res.new_id;
  });
  return res;
}

module.exports = { register, publishPanel };
