# msuhez-fixed-categories-embed-edit

Version corrigée selon la demande :

- `/creation`
- création du channel dans la catégorie `1504183820193370142`
- création d’un webhook dans le channel créé
- la fiche est envoyée directement par le bot `mushez`, sous forme d’embed comme l’ancienne forme
- ajout du champ `STATUT` sous `USDC ADR`
- ajout des boutons sous le message du webhook :
  - En cours
  - Traité
  - Modifier

## Commande

```txt
/creation
```

## Questions dans l’ordre

```txt
Nom du channel qui va être créé
Nom de la fiche
NOM DS
EMAIL DS
MDP DS
NOM CAZ
EMAIL CAZ
MDP CAZ
USDC ADR
STATUT
Screen VRM
Screen ADR
```

## Catégories fixes

Channel créé au départ dans :

```txt
1504183820193370142
```

Bouton `En cours` déplace vers :

```txt
1508178663756136468
```

Bouton `Traité` déplace vers :

```txt
1508178691719561318
```

## Bouton Modifier

Le bouton `Modifier` ouvre un formulaire avec :

```txt
Champ à modifier
Nouvelle valeur
```

Champs acceptés :

```txt
Nom fiche
NOM DS
EMAIL DS
MDP DS
NOM CAZ
EMAIL CAZ
MDP CAZ
USDC ADR
STATUT
Nom channel
```

Le message webhook est mis à jour automatiquement.

## Variables

Local `.env` :

```env
DISCORD_TOKEN=ton_token_bot
CLIENT_ID=id_application_du_bot
GUILD_ID=id_de_ton_serveur
DATA_DIR=./data
```

Railway :

```env
DISCORD_TOKEN=ton_token_bot
CLIENT_ID=id_application_du_bot
GUILD_ID=id_de_ton_serveur
DATA_DIR=/data
```

Optionnel :

```env
MOVE_BUTTON_1_LABEL=En cours
MOVE_BUTTON_2_LABEL=Traité
```

## Permissions

Le bot doit avoir :

- View Channels
- Send Messages
- Read Message History
- Manage Messages
- Manage Channels
- Manage Webhooks
- Attach Files
- Use Slash Commands

Dans Discord Developer Portal :

- Message Content Intent activé


## Version 4.1.0

Changement ajouté :

- Le champ `STATUT` n'est plus affiché dans un bloc texte copiable.
- Il apparaît maintenant comme un champ normal dans l'embed.


## Version mushez

Changement ajouté :

- Le bot ne demande plus `Nom du webhook`.
- La fiche est maintenant envoyée par le bot lui-même, pas par un webhook.


## Version 4.3.0 — message envoyé par le bot

Changement ajouté :

- La fiche n'est plus envoyée par un webhook.
- La fiche est envoyée directement par le bot `mushez`.
- Tu retrouves donc la photo de profil, le tag et le profil en ligne du bot.
- Les boutons restent envoyés juste dessous par le bot.
- Le bouton `Modifier` met à jour le message de fiche du bot.


## Version 4.3.1

Correction :

- suppression d'une ancienne référence à `FIXED_WEBHOOK_NAME`
- la fiche est bien envoyée directement par le bot, sans webhook


## Version 4.4.0

Ajout :

- Le bot demande maintenant `Nom de la fiche` juste après `Nom du channel`.
- Le nom de la fiche apparaît dans le titre de l'embed.
- Le bouton `Modifier` permet aussi de modifier `Nom fiche`.


## Version 4.5.0 — Clear + BENEFICES

Ajouts :

### `/clear`

Supprime les messages du salon où la commande est lancée.

```txt
/clear
```

Option :

```txt
/clear limite:2000
```

Par défaut, la limite est 1000 messages.

### Fiche BENEFICES

Le bot crée/réactualise automatiquement une fiche dans le channel :

```txt
1504183820193370144
```

Nom affiché :

```txt
💰 𝑩𝑬𝑵𝑬𝑭𝑰𝑪𝑬𝑺
```

Elle contient un compteur et deux boutons :

```txt
+33
-33
```

Tu peux aussi la recréer/réactualiser avec :

```txt
/benefices_setup
```

Le compteur est sauvegardé dans `data/db.json`.
