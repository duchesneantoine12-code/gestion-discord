// Config par défaut d'un serveur. Le site enregistre la même structure.
// Variables utilisables dans les textes : {user} {username} {server} {memberCount}

const emptyEmbed = () => ({
  enabled: true,
  title: '',
  description: '',
  color: '#2f6b4f',
  image: '',
  thumbnail: '',
  footer: '',
  author: '',
  fields: [],
});

// « Carte » = nouveau format de message Discord (Components V2) :
// un bloc avec barre de couleur, textes, séparateurs, galeries d'images, sections avec miniature.
// blocks: text | section (thumbnail ou bouton) | separator | gallery | banner (image générée)
//         terminal (texte coloré façon console) | progress (jauges) | buttons (boutons-liens)
const emptyCard = (blocks = []) => ({ accent: '', spoiler: false, blocks });

const defaults = () => ({
  dashboard_roles: [], // rôles qui donnent accès au site (en plus des admins)

  // Identité du bot propre à CE serveur
  identity: {
    nickname: '',
    avatar_url: '',
    banner_url: '',
    bio: '',
    accent: '#2fd47a', // couleur du serveur (site + cartes, tickets, panneaux)
    ambiance: 'vert',  // nom de la couleur choisie sur le site : vert | or | ambre | cyan | bleu | corail | lilas | glace
  },

  // Apparence du site quand on gère CE serveur (même thème que la compta ; le bot ne s'en sert pas)
  studio: {
    name: '',     // nom affiché dans le cadre en haut à gauche
    logo_url: '',
    greeting: '', // vide = « Bonjour » / « Bonsoir » selon l'heure
  },


  welcome: {
    enabled: false,
    channel_id: '',
    format: 'card', // embed | card
    card: emptyCard([
      { type: 'banner', style: 'grille', tag: 'Nouvelle arrivée', title: 'Bienvenue {username}', subtitle: '{memberCount}e membre de {server}', use_avatar: true, accent2: '#8fd3c8' },
      { type: 'text', content: 'Salut {user} ! Une nouvelle aube commence pour toi.' },
      { type: 'separator', divider: true, spacing: 'small' },
      { type: 'text', content: '-# Lis le règlement avant tout · Bon RP' },
    ]),
    content: 'Bienvenue {user} !',
    embed: {
      ...emptyEmbed(),
      title: 'Bienvenue sur {server}',
      description: 'Bonjour {user}, tu es notre {memberCount}e membre. Bonne aube à toi !',
      thumbnail: '{avatar}',
    },
    autoroles: [],
    dm: { enabled: false, content: '' },
  },

  goodbye: {
    enabled: false,
    channel_id: '',
    format: 'embed',
    card: emptyCard([{ type: 'text', content: '### {username} a quitté {server}\n-# Nous sommes maintenant {memberCount}.' }]),
    content: '',
    embed: {
      ...emptyEmbed(),
      title: 'Au revoir',
      description: '**{username}** a quitté {server}. Nous sommes maintenant {memberCount}.',
      color: '#6b4a2f',
    },
  },

  logs: {
    enabled: false,
    channels: {
      messages: '',
      members: '',
      roles: '',
      channels: '',
      voice: '',
      moderation: '',
      tickets: '',
    },
    events: {
      message_delete: true,
      message_edit: true,
      member_join: true,
      member_leave: true,
      member_roles: true,
      member_nickname: true,
      channel_create: true,
      channel_delete: true,
      role_create: true,
      role_delete: true,
      voice: true,
      ban: true,
    },
    ignored_channels: [],
  },

  tickets: {
    enabled: false,
    category_id: '',
    staff_roles: [],
    max_per_user: 1,
    name_format: 'ticket-{username}',
    open_message: 'Bonjour {user}, un membre du staff va te répondre. Explique ta demande ici.',
    panel: {
      channel_id: '',
      message_id: '',
      style: 'buttons', // buttons | select
      format: 'embed',
      card: emptyCard([
        { type: 'text', content: '## Besoin d\'aide ?\nChoisis le type de demande ci-dessous, un membre du staff te répond rapidement.' },
        { type: 'separator', divider: true, spacing: 'small' },
      ]),
      embed: {
        ...emptyEmbed(),
        title: 'Support',
        description: 'Clique sur un bouton ci-dessous pour ouvrir un ticket.',
      },
    },
    types: [
      { id: 'general', label: 'Question', emoji: '❓', description: 'Une question générale', category_id: '', staff_roles: [] },
    ],
  },

  role_panels: [], // [{id, name, channel_id, message_id, style, unique, format, card, embed, roles:[{role_id,label,emoji,button_style,description}]}]

  embeds: [], // [{id, name, channel_id, message_id, format, wide, card, content, embed}]
});

// Fusion profonde : garde la config enregistrée et complète avec les valeurs par défaut
function merge(base, saved) {
  if (Array.isArray(base)) return Array.isArray(saved) ? saved : base;
  if (base && typeof base === 'object') {
    const out = { ...base };
    if (saved && typeof saved === 'object' && !Array.isArray(saved)) {
      for (const k of Object.keys(saved)) out[k] = k in base ? merge(base[k], saved[k]) : saved[k];
    }
    return out;
  }
  return saved === undefined || saved === null ? base : saved;
}

module.exports = { defaults, merge, emptyEmbed, emptyCard };
