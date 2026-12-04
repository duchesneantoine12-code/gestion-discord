// =====================================================================
//  Bot Nouvelle-Aube — un seul bot pour tes 4 Discord,
//  chaque serveur a sa propre config modifiable depuis le site.
// =====================================================================
require('dotenv').config();
const { Client, GatewayIntentBits, Partials, ActivityType } = require('discord.js');

const store = require('./src/configStore');
const sync = require('./src/sync');
const actions = require('./src/actions');

if (!process.env.DISCORD_TOKEN) {
  console.error('❌ DISCORD_TOKEN manquant dans .env');
  process.exit(1);
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,        // ⚠️ à activer dans le Developer Portal
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,      // ⚠️ à activer dans le Developer Portal
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.GuildModeration,
  ],
  partials: [Partials.Message, Partials.Channel, Partials.GuildMember, Partials.User],
});

// Modules
require('./src/modules/welcome').register(client);
require('./src/modules/logs').register(client);
require('./src/modules/tickets').register(client);
require('./src/modules/roles').register(client);
sync.register(client);

client.once('clientReady', async () => {
  console.log(`✅ Connecté en tant que ${client.user.tag} sur ${client.guilds.cache.size} serveur(s)`);
  client.user.setActivity('Nouvelle-Aube', { type: ActivityType.Watching });

  await store.loadAll();
  store.subscribe();
  await sync.syncAll(client);
  actions.register(client);
});

process.on('unhandledRejection', (e) => console.error('[erreur]', e));

client.login(process.env.DISCORD_TOKEN);
