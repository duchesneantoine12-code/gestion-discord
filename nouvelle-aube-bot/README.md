# Bot Nouvelle-Aube + site de gestion

Un seul bot pour tes **4 Discord Nouvelle-Aube**. Chaque serveur a **sa propre config**, modifiable depuis le site :
messages d'arrivée/départ, logs, tickets, panneaux de rôles, embeds/annonces.
Quand tu enregistres sur le site, le bot applique les changements tout de suite (sans redémarrer).

```
nouvelle-aube-bot/
├── supabase/schema.sql   → base de données (à coller dans Supabase)
├── bot/                  → le bot Discord (Node.js, à héberger sur Nexus ou ton PC)
└── site/                 → le site de gestion (à mettre sur Vercel)
```

Comment ça marche : le site écrit la config dans Supabase → le bot la reçoit en temps réel.
Pour « Publier sur Discord », le site dépose une demande dans Supabase → le bot l'exécute et répond (succès ou erreur).
Personne ne peut voir ou modifier un serveur s'il n'en est pas admin (sécurité gérée par Supabase).

---

## 1. Supabase (5 min)

1. Crée un projet sur supabase.com (ou réutilise celui de ton site IRS, les tables ont des noms différents).
2. **SQL Editor → New query** → colle tout `supabase/schema.sql` → **Run**.
3. **Project Settings → API** : note l'**URL**, la clé **anon** (pour le site) et la clé **service_role** (pour le bot, secrète).

## 2. Application Discord

1. discord.com/developers/applications → **New Application** « Nouvelle-Aube ».
2. Onglet **Bot** :
   - **Reset Token** → copie le token (pour `bot/.env`).
   - Active **Server Members Intent** et **Message Content Intent** (obligatoire pour les logs et l'accès au site).
3. Onglet **OAuth2** :
   - Copie le **Client ID** et le **Client Secret** (pour Supabase, étape 3).
   - Dans **Redirects**, ajoute : `https://TON-PROJET.supabase.co/auth/v1/callback`
4. Invite le bot sur tes 4 serveurs avec ce lien (remplace `CLIENT_ID`) :

```
https://discord.com/oauth2/authorize?client_id=CLIENT_ID&scope=bot&permissions=268553360
```

> Dans chaque serveur, **monte le rôle du bot au-dessus** des rôles qu'il doit donner (autorôles, panneaux de rôles).

## 3. Connexion Discord sur le site

Dans Supabase :
1. **Authentication → Sign In / Providers → Discord** → active, colle le Client ID et le Client Secret.
2. **Authentication → URL Configuration** :
   - **Site URL** : l'adresse de ton site Vercel (ex. `https://nouvelle-aube-bot.vercel.app`)
   - **Redirect URLs** : ajoute la même adresse (et `http://localhost:5500` si tu testes en local).

## 4. Lancer le bot

```bash
cd bot
npm install
cp .env.example .env     # puis remplis DISCORD_TOKEN, SUPABASE_URL, SUPABASE_SERVICE_KEY
npm start
```

Tu dois voir : `✅ Connecté…`, `[sync] 4 serveur(s) synchronisé(s)`, `temps réel : SUBSCRIBED`.

Sur **Nexus** : envoie le dossier `bot/` (sans `node_modules`), fichier de démarrage `index.js`,
et mets les 3 variables du `.env` dans les variables d'environnement du panel.

## 5. Mettre le site en ligne (Vercel)

1. Remplis `site/config.js` avec l'URL Supabase et la clé **anon** (jamais la service_role).
2. Mets le projet sur GitHub, puis sur Vercel : **New Project** → ton dépôt → **Root Directory : `site`** → Deploy.
   (C'est un site statique, aucun réglage de build.)
3. Ouvre le site → **Se connecter avec Discord** → tes serveurs apparaissent à gauche.

---

## Ce qui rend le bot unique

- **Identité par serveur** (onglet Identité) : sur chacun des 4 Discord, le bot peut avoir son propre pseudo, avatar, bannière et bio. Exemple : « Veilleur » côté Staff, « Le Sceau » côté Gouvernement. Bouton « Appliquer sur Discord ».
  Le statut (« Regarde Nouvelle-Aube ») reste commun à tous les serveurs : Discord ne permet pas autre chose.
- **Couleur signature** : elle colore les cartes, les panneaux et les tickets de ce serveur.
- **Ambiance du site** (Aube, Marée, Braise, Givre) : le studio change de couleurs selon le serveur que tu gères.
- **Cartes** : nouveau format de messages Discord (Components V2) avec titres, séparateurs, galeries et images dans un seul bloc. Disponible pour l'accueil, le départ, les annonces, le panneau de tickets et les panneaux de rôles. Tu peux toujours repasser en « Embed classique ».

### Studio (apparence du site par Discord)

Le site a le **même thème que la Compta Nouvelle-Aube** : fond noir-vert avec une constellation, titres en Great Vibes, texte en Inter et boutons en forme de pastilles.
Dans l'onglet **Studio**, chaque serveur peut changer le nom dans le cadre en haut à gauche, le logo, la salutation et sa couleur. Le vert de la compta est la couleur par défaut, et tu peux aussi choisir or, ambre, cyan, bleu, corail, lilas, glace ou une couleur précise.

### Intégrations futuristes (cartes)

Les blocs disponibles :
- **Bannière générée** : le bot dessine une image (avatar du membre dans un anneau lumineux, grille néon, hologramme, aurore ou nuit). Il faut le paquet `@napi-rs/canvas`, déjà présent dans `package.json`. Sans lui, le bot ignore simplement les bannières.
- **Terminal** : texte coloré façon console.
- **Jauges** : barres de progression ▰▰▰▱▱.
- **Boutons-liens** : jusqu'à 5 boutons qui ouvrent un site.
- **Texte + image ou bouton** : une miniature ou un bouton-lien à droite du texte.
- Texte, galerie d'images et séparateur.

Il y a aussi des **modèles** en un clic : Holo, Terminal, Signal, Arrivée.

### Annonces pleine largeur

Pour chaque annonce, l'option « Pleine largeur sur Discord » ajoute une image transparente très large, qui pousse Discord à afficher le message à sa largeur maximale.

> Les fichiers `bot/src/banner.js` et `site/banner.js` sont identiques : si tu modifies le dessin des bannières, copie le fichier aux deux endroits.

## Mode démo

Si `site/config.js` n'est pas rempli, le site s'ouvre en **mode démo**, avec 4 serveurs d'exemple. Rien n'est envoyé sur Discord.
Le bouton « Réinitialiser » remet la démo à zéro.

## Ajouter le bot sur un nouveau Discord

1. Ouvre le lien d'invitation (étape 2.4), choisis le serveur, valide.
2. Le bot crée tout seul la fiche du serveur et sa config, puis la liste des admins.
3. Le site le détecte en moins de 20 secondes : le serveur apparaît dans le menu à gauche avec le message « Nouveau serveur ». Tu n'as pas besoin de recharger la page.

Pour avoir un bouton « + Inviter le bot » dans le menu, colle ton lien d'invitation dans `site/config.js` → `BOT_INVITE_URL`.
Si tu retires le bot d'un serveur, ce serveur reste sur le site, marqué « hors ligne ».

## Qui a accès au site ?

Pour chaque serveur, automatiquement : le propriétaire + ceux qui ont **Administrateur** ou **Gérer le serveur**.
Dans l'onglet **Accès au site**, tu peux ajouter des rôles staff en plus (par serveur).
Mets ton ID Discord dans `OWNER_DISCORD_ID` (bot/.env) pour être toujours admin des 4.

## Variables dans les messages

| Variable | Remplacée par |
|---|---|
| `{user}` | mention du membre |
| `{username}` | son pseudo |
| `{server}` | nom du serveur |
| `{memberCount}` | nombre de membres |
| `{avatar}` | photo du membre (pour la miniature) |
| `{type}` | type de ticket (nom du salon de ticket) |

## Problèmes fréquents

- **Aucun serveur sur le site** → le bot n'est pas allumé, ou les intents ne sont pas activés, ou tu n'as pas « Gérer le serveur ».
- **« Le bot ne répond pas »** au moment de publier → le bot est éteint ou la clé service_role est fausse.
- **Les rôles ne se donnent pas** → le rôle du bot est en dessous du rôle à donner, ou il lui manque « Gérer les rôles ».
- **Les logs n'affichent pas le contenu des messages** → active « Message Content Intent ».
