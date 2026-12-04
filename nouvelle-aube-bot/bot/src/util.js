const {
  EmbedBuilder, MessageFlags, ContainerBuilder, TextDisplayBuilder, SectionBuilder, ThumbnailBuilder,
  SeparatorBuilder, SeparatorSpacingSize, MediaGalleryBuilder, MediaGalleryItemBuilder,
  ActionRowBuilder, ButtonBuilder, ButtonStyle, AttachmentBuilder,
} = require('discord.js');
const { renderBanner, wideSpacer } = require('./render');

function vars(member, guild) {
  const user = member?.user || member;
  return {
    '{user}': user ? `<@${user.id}>` : '',
    '{username}': user?.globalName || user?.username || '',
    '{tag}': user?.tag || user?.username || '',
    '{userid}': user?.id || '',
    '{avatar}': user?.displayAvatarURL ? user.displayAvatarURL({ size: 256 }) : '',
    '{server}': guild?.name || '',
    '{memberCount}': String(guild?.memberCount ?? ''),
    '{servericon}': guild?.iconURL ? guild.iconURL({ size: 256 }) || '' : '',
  };
}

function fill(text, v = {}) {
  if (!text) return '';
  let out = String(text);
  for (const [k, val] of Object.entries(v)) out = out.split(k).join(val);
  return out;
}

function parseColor(c) {
  if (!c) return 0x2f6b4f;
  const n = parseInt(String(c).replace('#', ''), 16);
  return Number.isNaN(n) ? 0x2f6b4f : n;
}

const isUrl = (s) => /^https?:\/\//i.test(s || '');

// Construit un embed Discord à partir de la config du site
function buildEmbed(cfg, v = {}) {
  if (!cfg || cfg.enabled === false) return null;
  const e = new EmbedBuilder().setColor(parseColor(cfg.color));
  const title = fill(cfg.title, v);
  const desc = fill(cfg.description, v);
  const img = fill(cfg.image, v);
  const thumb = fill(cfg.thumbnail, v);
  const footer = fill(cfg.footer, v);
  const author = fill(cfg.author, v);
  if (title) e.setTitle(title.slice(0, 256));
  if (desc) e.setDescription(desc.slice(0, 4096));
  if (isUrl(img)) e.setImage(img);
  if (isUrl(thumb)) e.setThumbnail(thumb);
  if (footer) e.setFooter({ text: footer.slice(0, 2048) });
  if (author) e.setAuthor({ name: author.slice(0, 256) });
  if (cfg.timestamp) e.setTimestamp();
  const fields = (cfg.fields || [])
    .filter((f) => f && f.name && f.value)
    .slice(0, 25)
    .map((f) => ({ name: fill(f.name, v).slice(0, 256), value: fill(f.value, v).slice(0, 1024), inline: !!f.inline }));
  if (fields.length) e.addFields(fields);
  // Discord refuse un embed totalement vide
  if (!title && !desc && !fields.length && !isUrl(img)) return null;
  return e;
}

// ---------------------------------------------------------------------
// Blocs « futuristes » transformés en texte Discord
// ---------------------------------------------------------------------
const ANSI = { gris: 30, rouge: 31, vert: 32, jaune: 33, bleu: 34, rose: 35, cyan: 36, blanc: 37 };
function terminalText(b, v) {
  const code = ANSI[b.color] || 36;
  const lines = fill(b.content, v).split('\n').map((l) => `\u001b[1;${code}m${b.prompt ? '› ' : ''}${l}\u001b[0m`);
  const title = b.title ? `\u001b[0;30m// ${fill(b.title, v)}\u001b[0m\n` : '';
  return ('```ansi\n' + title + lines.join('\n') + '\n```').slice(0, 4000);
}
function progressText(b, v) {
  return (b.items || [])
    .filter((it) => it.label)
    .map((it) => {
      const max = Number(it.max) || 100;
      const val = Math.max(0, Math.min(max, Number(it.value) || 0));
      const pct = Math.round((val / max) * 100);
      const n = Math.round((pct / 100) * 14);
      return `**${fill(it.label, v)}**\n\`${'▰'.repeat(n)}${'▱'.repeat(14 - n)}\` ${pct}%`;
    })
    .join('\n')
    .slice(0, 4000);
}
function linkButtons(list, v) {
  const row = new ActionRowBuilder();
  for (const bt of (list || []).slice(0, 5)) {
    const url = fill(bt.url, v);
    if (!bt.label || !isUrl(url)) continue;
    const b = new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel(fill(bt.label, v).slice(0, 80)).setURL(url);
    if (bt.emoji) b.setEmoji(bt.emoji);
    row.addComponents(b);
  }
  return row.components.length ? row : null;
}

// Carte Components V2 : un conteneur avec barre de couleur et blocs empilés
// files : liste où l'on ajoute les images générées (bannières)
async function buildCard(card, v = {}, rows = [], fallbackAccent, files = [], wide = false) {
  const c = new ContainerBuilder();
  const accent = card?.accent || fallbackAccent || '#e3b866';
  c.setAccentColor(parseColor(accent));
  if (card?.spoiler) c.setSpoiler(true);
  let count = 0;
  const text = (t) => { c.addTextDisplayComponents(new TextDisplayBuilder().setContent(t.slice(0, 4000))); count++; };

  for (const [i, b] of (card?.blocks || []).entries()) {
    if (b.type === 'text' && b.content) text(fill(b.content, v));
    else if (b.type === 'section' && b.content) {
      const s = new SectionBuilder().addTextDisplayComponents(new TextDisplayBuilder().setContent(fill(b.content, v).slice(0, 4000)));
      const thumb = fill(b.thumbnail, v);
      const btUrl = fill(b.button?.url, v);
      if (b.accessory === 'button' && b.button?.label && isUrl(btUrl)) {
        const bt = new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel(fill(b.button.label, v).slice(0, 80)).setURL(btUrl);
        if (b.button.emoji) bt.setEmoji(b.button.emoji);
        s.setButtonAccessory(bt);
        c.addSectionComponents(s); count++;
      } else if (isUrl(thumb)) {
        s.setThumbnailAccessory(new ThumbnailBuilder().setURL(thumb));
        c.addSectionComponents(s); count++;
      } else text(fill(b.content, v)); // une section sans accessoire n'est pas acceptée
    } else if (b.type === 'separator') {
      c.addSeparatorComponents(new SeparatorBuilder().setDivider(b.divider !== false).setSpacing(b.spacing === 'large' ? SeparatorSpacingSize.Large : SeparatorSpacingSize.Small));
    } else if (b.type === 'gallery') {
      const urls = (b.images || []).map((u) => fill(u, v)).filter(isUrl).slice(0, 10);
      if (urls.length) { c.addMediaGalleryComponents(new MediaGalleryBuilder().addItems(urls.map((u) => new MediaGalleryItemBuilder().setURL(u)))); count++; }
    } else if (b.type === 'banner') {
      const name = `na-banner-${i}.png`;
      const png = await renderBanner({
        style: b.style, accent, accent2: b.accent2 || '#8fd3c8', bg: b.bg || '#0b1410',
        title: fill(b.title, v), subtitle: fill(b.subtitle, v), tag: fill(b.tag, v),
        initials: (v['{username}'] || v['{server}'] || 'NA').slice(0, 2),
      }, b.use_avatar ? v['{avatar}'] : null).catch((e) => { console.error('[render]', e.message); return null; });
      if (png) {
        files.push(new AttachmentBuilder(png, { name }));
        c.addMediaGalleryComponents(new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(`attachment://${name}`)));
        count++;
      }
    } else if (b.type === 'terminal' && b.content) text(terminalText(b, v));
    else if (b.type === 'progress') { const t = progressText(b, v); if (t) text(t); }
    else if (b.type === 'buttons') {
      const row = linkButtons(b.buttons, v);
      if (row) { c.addActionRowComponents(row); count++; }
    }
  }
  if (wide && count) {
    files.push(new AttachmentBuilder(wideSpacer(), { name: 'na-wide.png' }));
    c.addMediaGalleryComponents(new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL('attachment://na-wide.png')));
  }
  for (const r of rows) c.addActionRowComponents(r);
  if (!count && !rows.length) return null;
  return c;
}

// Message complet prêt à envoyer — format « embed » (classique) ou « card » (Components V2)
// rows : rangées de boutons / menus à ajouter (panneaux)
async function buildMessage(holder, v = {}, rows = [], fallbackAccent) {
  const allowedMentions = { parse: ['users', 'roles'] };
  const files = [];
  if (holder.format === 'card') {
    const card = await buildCard(holder.card, v, rows, fallbackAccent, files, !!holder.wide);
    if (!card) return {};
    return { components: [card], flags: MessageFlags.IsComponentsV2, allowedMentions, files };
  }
  const msg = { allowedMentions, files };
  const text = fill(holder.content, v);
  if (text) msg.content = text.slice(0, 2000);
  const e = buildEmbed(holder.embed, v);
  if (e) {
    // Pleine largeur : une image transparente très large force Discord à étirer l'embed
    if (holder.wide && !e.data.image) {
      e.setImage('attachment://na-wide.png');
      files.push(new AttachmentBuilder(wideSpacer(), { name: 'na-wide.png' }));
    }
    msg.embeds = [e];
  }
  if (rows.length) msg.components = rows;
  return msg;
}

const isEmptyMessage = (m) => !m.content && !m.embeds && !(m.components && m.components.length);

// Publie ou met à jour un message. Si le format a changé (embed ↔ carte), on remplace le message.
async function publishOrEdit(channel, messageId, msg) {
  if (messageId) {
    const old = await channel.messages.fetch(messageId).catch(() => null);
    if (old) {
      const wasCard = old.flags.has(MessageFlags.IsComponentsV2);
      const isCard = !!(msg.flags && msg.flags === MessageFlags.IsComponentsV2);
      if (wasCard === isCard) {
        const base = { files: msg.files || [], attachments: [], allowedMentions: msg.allowedMentions };
        const edit = isCard
          ? { ...base, components: msg.components }
          : { ...base, content: msg.content ?? null, embeds: msg.embeds || [], components: msg.components || [] };
        const ok = await old.edit(edit).then(() => true).catch((e) => { console.error('[edit]', e.message); return false; });
        if (ok) return { message_id: old.id, edited: true };
      }
      await old.delete().catch(() => {});
    }
  }
  const sent = await channel.send(msg);
  return { message_id: sent.id, edited: false, new_id: sent.id };
}

async function fetchTextChannel(guild, id) {
  if (!id) return null;
  const ch = guild.channels.cache.get(id) || (await guild.channels.fetch(id).catch(() => null));
  return ch && ch.isTextBased() ? ch : null;
}

module.exports = { vars, fill, parseColor, buildEmbed, buildCard, buildMessage, isEmptyMessage, publishOrEdit, fetchTextChannel };
