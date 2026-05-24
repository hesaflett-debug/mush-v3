require("dotenv").config();

const fs = require("node:fs");
const path = require("node:path");

const {
  ActionRowBuilder,
  AttachmentBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  Client,
  EmbedBuilder,
  Events,
  GatewayIntentBits,
  ModalBuilder,
  PermissionFlagsBits,
  REST,
  Routes,
  SlashCommandBuilder,
  TextInputBuilder,
  TextInputStyle,
} = require("discord.js");

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "..", "data");
const DB_FILE = path.join(DATA_DIR, "db.json");

// Catégorie où le channel est créé au départ
const CREATE_CATEGORY_ID = "1504183820193370142";

// Catégories des deux boutons
const MOVE_CATEGORY_1_ID = "1508178663756136468";
const MOVE_CATEGORY_2_ID = "1508178691719561318";

const MOVE_BUTTON_1_LABEL = process.env.MOVE_BUTTON_1_LABEL || "En cours";
const MOVE_BUTTON_2_LABEL = process.env.MOVE_BUTTON_2_LABEL || "Traité";

// Channel fixe pour la fiche BENEFICES
const BENEFICES_CHANNEL_ID = "1504183820193370144";


const FIELD_ALIASES = {
  "nom fiche": "nomFiche",
  "nom de la fiche": "nomFiche",
  "fiche": "nomFiche",
  "nom ds": "nomDs",
  "email ds": "emailDs",
  "mdp ds": "mdpDs",
  "nom caz": "nomCaz",
  "email caz": "emailCaz",
  "mdp caz": "mdpCaz",
  "usdc adr": "usdcAdr",
  "statut": "statut",
  "nom channel": "channelDisplayName",
  "nom du channel": "channelDisplayName",
  "channel": "channelDisplayName",
};

const FIELD_LABELS = {
  nomFiche: "Nom de la fiche",
  nomDs: "NOM DS",
  emailDs: "EMAIL DS",
  mdpDs: "MDP DS",
  nomCaz: "NOM CAZ",
  emailCaz: "EMAIL CAZ",
  mdpCaz: "MDP CAZ",
  usdcAdr: "USDC ADR",
  statut: "STATUT",
  channelDisplayName: "Nom du channel",
};

function ensureDB() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

  if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify({ channels: {} }, null, 2), "utf8");
  }
}

function loadDB() {
  ensureDB();

  let db;
  try {
    db = JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
  } catch {
    db = {};
  }

  db.channels ??= {};
  db.benefices ??= { messageId: null, total: 0 };
  db.benefices.messageId ??= null;
  db.benefices.total ??= 0;
  return db;
}

function saveDB(db) {
  ensureDB();
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), "utf8");
}

function normalizeText(value) {
  return String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .trim();
}

function normalizeFieldName(value) {
  const key = normalizeText(value).replace(/-/g, " ");
  return FIELD_ALIASES[key] || null;
}

function sanitizeChannelName(name) {
  const cleaned = normalizeText(name)
    .replace(/['"]/g, "")
    .replace(/[^a-z0-9-_ ]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 90);

  return cleaned || `fiche-${Date.now().toString(36)}`;
}

function safeWebhookName(name) {
  const cleaned = String(name || "msuhez")
    .trim()
    .replace(/[`@#]/g, "")
    .slice(0, 80);

  return cleaned || "msuhez";
}

function makeFicheId() {
  const d = new Date();
  const ymd = d.toISOString().slice(0, 10).replaceAll("-", "");
  const random = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `${ymd}-${random}`;
}

function valueBlock(value) {
  const text = String(value ?? "").trim() || "—";
  return `\`${text.slice(0, 950)}\``;
}

function longValueBlock(value) {
  const text = String(value ?? "").trim() || "—";
  return `\`\`\`txt\n${text.replace(/```/g, "'''").slice(0, 950)}\n\`\`\``;
}

function plainFieldValue(value) {
  const text = String(value ?? "").trim() || "—";
  return text.replace(/[`]/g, "'").slice(0, 950);
}

function buildFicheEmbed(record) {
  const data = record.data || {};

  return new EmbedBuilder()
    .setTitle(`${record.nomFiche || "Fiche msuhez"} #${record.ficheId || record.channelId}`)
    .setColor(0xe74c3c)
    .addFields(
      { name: "Nom DS", value: valueBlock(data.nomDs), inline: true },
      { name: "MDP DS", value: valueBlock(data.mdpDs), inline: true },
      { name: "Email DS", value: valueBlock(data.emailDs), inline: true },
      { name: "Nom CAZ", value: valueBlock(data.nomCaz), inline: true },
      { name: "MDP CAZ", value: valueBlock(data.mdpCaz), inline: true },
      { name: "Email CAZ", value: valueBlock(data.emailCaz), inline: true },
      { name: "USDC ADR", value: longValueBlock(data.usdcAdr), inline: false },
      { name: "STATUT", value: plainFieldValue(data.statut), inline: false }
    )
    .setFooter({
      text: `Créée par ${record.createdByTag || record.createdBy} • ID: ${record.ficheId || record.channelId}`,
    })
    .setTimestamp(new Date(record.updatedAt || record.createdAt || Date.now()));
}

async function editBotFicheMessage(client, record) {
  if (!record?.channelId || !record?.ficheMessageId) {
    throw new Error("Message de fiche introuvable dans la base.");
  }

  const channel = await client.channels.fetch(record.channelId).catch(() => null);
  if (!channel || !channel.isTextBased()) {
    throw new Error("Channel de fiche introuvable.");
  }

  const message = await channel.messages.fetch(record.ficheMessageId).catch(() => null);
  if (!message) {
    throw new Error("Message de fiche introuvable.");
  }

  await message.edit({
    embeds: [buildFicheEmbed(record)],
    allowedMentions: { parse: [] },
  });
}

async function safeDelete(message) {
  try {
    if (message?.deletable) await message.delete();
  } catch {
    // Ignore si permission manquante.
  }
}

async function askText(channel, userId, question, clean = true) {
  while (true) {
    const prompt = await channel.send(question);

    const collected = await channel.awaitMessages({
      filter: (msg) => msg.author.id === userId,
      max: 1,
      time: 10 * 60 * 1000,
    });

    if (!collected.size) {
      if (clean) await safeDelete(prompt);
      throw new Error("Temps écoulé.");
    }

    const answer = collected.first();
    const content = answer.content?.trim();

    if (content?.toLowerCase() === "annuler") {
      if (clean) {
        await safeDelete(prompt);
        await safeDelete(answer);
      }
      throw new Error("Création annulée.");
    }

    if (!content) {
      await channel.send("Réponse vide. Renvoie une valeur ou écris `annuler`.");
      if (clean) {
        await safeDelete(prompt);
        await safeDelete(answer);
      }
      continue;
    }

    if (clean) {
      await safeDelete(prompt);
      await safeDelete(answer);
    }

    return content;
  }
}

async function attachmentToFile(attachment, fallbackName) {
  const response = await fetch(attachment.url);

  if (!response.ok) {
    throw new Error(`Impossible de télécharger la pièce jointe (${response.status}).`);
  }

  const arrayBuffer = await response.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  if (buffer.length > 20 * 1024 * 1024) {
    throw new Error("La pièce jointe est trop lourde. Maximum conseillé : 20 Mo.");
  }

  const safeName =
    String(attachment.name || fallbackName)
      .replace(/[^a-zA-Z0-9._-]/g, "_")
      .slice(0, 90) || fallbackName;

  return new AttachmentBuilder(buffer, { name: safeName });
}

async function askAttachment(channel, userId, question, clean = true, fallbackName = "screen.png") {
  while (true) {
    const prompt = await channel.send(question);

    const collected = await channel.awaitMessages({
      filter: (msg) => msg.author.id === userId,
      max: 1,
      time: 10 * 60 * 1000,
    });

    if (!collected.size) {
      if (clean) await safeDelete(prompt);
      throw new Error("Temps écoulé.");
    }

    const answer = collected.first();

    if (answer.content?.trim().toLowerCase() === "annuler") {
      if (clean) {
        await safeDelete(prompt);
        await safeDelete(answer);
      }
      throw new Error("Création annulée.");
    }

    const attachment = answer.attachments.first();

    if (!attachment) {
      await channel.send("Il faut envoyer une pièce jointe. Tu peux écrire `annuler` pour stopper.");
      if (clean) {
        await safeDelete(prompt);
        await safeDelete(answer);
      }
      continue;
    }

    const file = await attachmentToFile(attachment, fallbackName);

    if (clean) {
      await safeDelete(prompt);
      await safeDelete(answer);
    }

    return file;
  }
}

function buildMoveButtons(channelId) {
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`move:${channelId}:cat1`)
        .setLabel(MOVE_BUTTON_1_LABEL)
        .setStyle(ButtonStyle.Primary),
      new ButtonBuilder()
        .setCustomId(`move:${channelId}:cat2`)
        .setLabel(MOVE_BUTTON_2_LABEL)
        .setStyle(ButtonStyle.Success),
      new ButtonBuilder()
        .setCustomId(`edit:${channelId}`)
        .setLabel("Modifier")
        .setStyle(ButtonStyle.Secondary)
    ),
  ];
}

function canManage(interaction, channelRecord) {
  const isCreator = interaction.user.id === channelRecord?.createdBy;
  const isAdmin = interaction.memberPermissions?.has(PermissionFlagsBits.Administrator);
  const canManageChannels = interaction.memberPermissions?.has(PermissionFlagsBits.ManageChannels);

  return Boolean(isCreator || isAdmin || canManageChannels);
}

async function getCategoryOrFail(guild, categoryId, label) {
  const category = await guild.channels.fetch(categoryId).catch(() => null);

  if (!category || category.type !== ChannelType.GuildCategory) {
    throw new Error(`Catégorie ${label} introuvable ou invalide. ID: ${categoryId}`);
  }

  return category;
}



function buildBeneficesPayload(total) {
  const numericTotal = Number(total) || 0;

  const embed = new EmbedBuilder()
    .setTitle("💰 𝑩𝑬𝑵𝑬𝑭𝑰𝑪𝑬𝑺")
    .setColor(0xf1c40f)
    .setDescription(
      [
        "```txt",
        `Compteur : ${numericTotal} €`,
        "```",
      ].join("\n")
    )
    .setFooter({ text: "Boutons : +33 / -33" })
    .setTimestamp(new Date());

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId("benefices:plus")
      .setLabel("+33")
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId("benefices:minus")
      .setLabel("-33")
      .setStyle(ButtonStyle.Danger)
  );

  return {
    embeds: [embed],
    components: [row],
    allowedMentions: { parse: [] },
  };
}

async function ensureBeneficesMessage(client) {
  const db = loadDB();
  const channel = await client.channels.fetch(BENEFICES_CHANNEL_ID).catch(() => null);

  if (!channel || !channel.isTextBased()) {
    console.warn(`Channel BENEFICES introuvable ou inaccessible: ${BENEFICES_CHANNEL_ID}`);
    return null;
  }

  if (db.benefices?.messageId) {
    const existingMessage = await channel.messages.fetch(db.benefices.messageId).catch(() => null);

    if (existingMessage) {
      await existingMessage.edit(buildBeneficesPayload(db.benefices.total));
      return existingMessage;
    }
  }

  const sent = await channel.send(buildBeneficesPayload(db.benefices.total || 0));
  db.benefices = {
    messageId: sent.id,
    total: Number(db.benefices?.total) || 0,
  };
  saveDB(db);

  return sent;
}

async function clearChannelMessages(interaction, limit) {
  const channel = interaction.channel;

  if (!channel || !channel.isTextBased()) {
    throw new Error("Cette commande doit être utilisée dans un salon texte.");
  }

  let deleted = 0;
  let scanned = 0;
  let before;
  const maxToScan = Math.max(1, Math.min(Number(limit) || 1000, 2000));

  while (scanned < maxToScan) {
    const fetchLimit = Math.min(100, maxToScan - scanned);
    const messages = await channel.messages.fetch({ limit: fetchLimit, before }).catch(() => null);

    if (!messages || messages.size === 0) break;

    scanned += messages.size;
    before = messages.last()?.id;

    // Supprime les messages récents en bulk. Le second paramètre ignore ceux de plus de 14 jours.
    const bulkDeleted = await channel.bulkDelete(messages, true).catch(() => null);
    if (bulkDeleted) deleted += bulkDeleted.size;

    // Supprime individuellement ce qui reste, notamment les vieux messages.
    for (const message of messages.values()) {
      if (bulkDeleted?.has(message.id)) continue;

      const ok = await message.delete().then(() => true).catch(() => false);
      if (ok) deleted += 1;
    }

    if (messages.size < fetchLimit) break;
  }

  return deleted;
}


async function createWorkflow(interaction) {
  const startChannel = interaction.channel;

  if (!startChannel || !startChannel.isTextBased() || !interaction.guild) {
    return interaction.reply({
      content: "Cette commande doit être lancée dans un salon texte du serveur.",
      ephemeral: true,
    });
  }

  await interaction.reply({
    content:
      "Création lancée ✅\n" +
      "Je vais te poser les questions dans l’ordre.\n" +
      "Le channel sera créé dans la catégorie configurée.\n" +
      "Écris `annuler` pour stopper.",
    ephemeral: true,
  });

  try {
    const createCategory = await getCategoryOrFail(interaction.guild, CREATE_CATEGORY_ID, "création");

    const channelDisplayName = await askText(
      startChannel,
      interaction.user.id,
      "1/12 — **Nom du channel qui va être créé**",
      true
    );

    const nomFiche = await askText(
      startChannel,
      interaction.user.id,
      "2/12 — **Nom de la fiche**",
      true
    );

    const channelName = sanitizeChannelName(channelDisplayName);

    const createdChannel = await interaction.guild.channels.create({
      name: channelName,
      type: ChannelType.GuildText,
      parent: createCategory.id,
      reason: `Channel créé via msuhez par ${interaction.user.tag}`,
    });

    await startChannel.send(`Channel créé ✅ Continue ici : ${createdChannel}`);

    const intro = await createdChannel.send(
      `${interaction.user}, continue ici.\n` +
      "Je vais poser les questions dans l’ordre.\n" +
      "Les réponses seront supprimées si le bot a la permission **Manage Messages**."
    );

    const nomDs = await askText(createdChannel, interaction.user.id, "3/12 — **NOM DS**", true);
    const emailDs = await askText(createdChannel, interaction.user.id, "4/12 — **EMAIL DS**", true);
    const mdpDs = await askText(createdChannel, interaction.user.id, "5/12 — **MDP DS**", true);
    const nomCaz = await askText(createdChannel, interaction.user.id, "6/12 — **NOM CAZ**", true);
    const emailCaz = await askText(createdChannel, interaction.user.id, "7/12 — **EMAIL CAZ**", true);
    const mdpCaz = await askText(createdChannel, interaction.user.id, "8/12 — **MDP CAZ**", true);
    const usdcAdr = await askText(createdChannel, interaction.user.id, "9/12 — **USDC ADR**", true);
    const statut = await askText(createdChannel, interaction.user.id, "10/12 — **STATUT**", true);

    const screenVrm = await askAttachment(
      createdChannel,
      interaction.user.id,
      "11/12 — **Screen VRM** : envoie la pièce jointe.",
      true,
      "screen-vrm.png"
    );

    const screenAdr = await askAttachment(
      createdChannel,
      interaction.user.id,
      "12/12 — **Screen ADR** : envoie la pièce jointe.",
      true,
      "screen-adr.png"
    );

    await safeDelete(intro);

    const ficheId = makeFicheId();

    const record = {
      channelId: createdChannel.id,
      channelName: createdChannel.name,
      channelDisplayName,
      nomFiche,
      createCategoryId: CREATE_CATEGORY_ID,
      moveCategory1Id: MOVE_CATEGORY_1_ID,
      moveCategory2Id: MOVE_CATEGORY_2_ID,
      ficheMessageId: null,
      controlMessageId: null,
      ficheId,
      createdBy: interaction.user.id,
      createdByTag: interaction.user.tag,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      status: "created",
      data: {
        nomDs,
        emailDs,
        mdpDs,
        nomCaz,
        emailCaz,
        mdpCaz,
        usdcAdr,
        statut,
      },
    };

    const ficheMessage = await createdChannel.send({
      embeds: [buildFicheEmbed(record)],
      files: [screenVrm, screenAdr],
      allowedMentions: { parse: [] },
    });

    record.ficheMessageId = ficheMessage.id;

    const controlMessage = await createdChannel.send({
      content:
        "Déplacer / modifier ce channel :\n" +
        `• **${MOVE_BUTTON_1_LABEL}** → catégorie \`${MOVE_CATEGORY_1_ID}\`\n` +
        `• **${MOVE_BUTTON_2_LABEL}** → catégorie \`${MOVE_CATEGORY_2_ID}\`\n` +
        "• **Modifier** → modifier une info de la fiche",
      components: buildMoveButtons(createdChannel.id),
    });

    record.controlMessageId = controlMessage.id;

    const db = loadDB();
    db.channels[createdChannel.id] = record;
    saveDB(db);

    await createdChannel.send("Fiche créée ✅");
  } catch (error) {
    await startChannel.send(`Création arrêtée : ${error.message}`);
  }
}

const commands = [
  new SlashCommandBuilder()
    .setName("creation")
    .setDescription("Crée un channel, pose les questions, crée la fiche et les boutons."),

  new SlashCommandBuilder()
    .setName("clear")
    .setDescription("Supprime les messages du salon actuel.")
    .addIntegerOption((option) =>
      option
        .setName("limite")
        .setDescription("Nombre maximum de messages à supprimer. Par défaut : 1000")
        .setMinValue(1)
        .setMaxValue(2000)
        .setRequired(false)
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages),

  new SlashCommandBuilder()
    .setName("benefices_setup")
    .setDescription("Crée ou réactualise la fiche BENEFICES dans le channel prévu.")
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
].map((command) => command.toJSON());

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
});

client.once(Events.ClientReady, async () => {
  console.log(`Connecté en tant que ${client.user.tag}`);

  const missing = ["DISCORD_TOKEN", "CLIENT_ID", "GUILD_ID"].filter((key) => !process.env[key]);

  if (missing.length) {
    console.error(`Variables manquantes dans .env / Railway: ${missing.join(", ")}`);
    process.exit(1);
  }

  const rest = new REST({ version: "10" }).setToken(process.env.DISCORD_TOKEN);

  try {
    await rest.put(
      Routes.applicationGuildCommands(process.env.CLIENT_ID, process.env.GUILD_ID),
      { body: commands }
    );
    console.log("Commandes slash enregistrées.");
  } catch (error) {
    console.error("Erreur enregistrement commandes:", error);
  }

  try {
    await ensureBeneficesMessage(client);
    console.log("Fiche BENEFICES vérifiée.");
  } catch (error) {
    console.error("Erreur fiche BENEFICES:", error);
  }
});

client.on(Events.InteractionCreate, async (interaction) => {
  try {
    if (interaction.isChatInputCommand()) {
      if (interaction.commandName === "creation") {
        return createWorkflow(interaction);
      }

      if (interaction.commandName === "clear") {
        const limit = interaction.options.getInteger("limite") || 1000;

        await interaction.reply({
          content: `Nettoyage en cours... limite : ${limit} messages.`,
          ephemeral: true,
        });

        const deleted = await clearChannelMessages(interaction, limit);

        return interaction.followUp({
          content: `Clear terminé ✅ Messages supprimés : ${deleted}`,
          ephemeral: true,
        });
      }

      if (interaction.commandName === "benefices_setup") {
        await ensureBeneficesMessage(interaction.client);

        return interaction.reply({
          content: `Fiche BENEFICES créée/réactualisée ✅ → <#${BENEFICES_CHANNEL_ID}>`,
          ephemeral: true,
        });
      }
    }

    if (interaction.isButton()) {
      const [action, channelId, target] = interaction.customId.split(":");

      if (action === "benefices") {
        const db = loadDB();
        const direction = channelId; // plus ou minus
        const delta = direction === "plus" ? 33 : -33;

        db.benefices ??= { messageId: null, total: 0 };
        db.benefices.total = (Number(db.benefices.total) || 0) + delta;
        saveDB(db);

        await interaction.update(buildBeneficesPayload(db.benefices.total));
        return;
      }

      const db = loadDB();
      const channelRecord = db.channels[channelId];

      if (!canManage(interaction, channelRecord)) {
        return interaction.reply({
          content: "Tu n’as pas la permission de déplacer/modifier ce channel.",
          ephemeral: true,
        });
      }

      if (action === "edit") {
        const modal = new ModalBuilder()
          .setCustomId(`editInfo:${channelId}`)
          .setTitle("Modifier une info");

        const fieldInput = new TextInputBuilder()
          .setCustomId("champ")
          .setLabel("Champ à modifier")
          .setPlaceholder("Ex: Nom fiche, NOM DS, EMAIL DS, USDC ADR, STATUT...")
          .setStyle(TextInputStyle.Short)
          .setRequired(true);

        const valueInput = new TextInputBuilder()
          .setCustomId("valeur")
          .setLabel("Nouvelle valeur")
          .setStyle(TextInputStyle.Paragraph)
          .setRequired(true);

        modal.addComponents(
          new ActionRowBuilder().addComponents(fieldInput),
          new ActionRowBuilder().addComponents(valueInput)
        );

        return interaction.showModal(modal);
      }

      if (action !== "move") return;

      const channel = await interaction.guild.channels.fetch(channelId).catch(() => null);

      if (!channel || channel.type !== ChannelType.GuildText) {
        return interaction.reply({
          content: "Channel introuvable ou inaccessible.",
          ephemeral: true,
        });
      }

      const categoryId = target === "cat1" ? MOVE_CATEGORY_1_ID : MOVE_CATEGORY_2_ID;
      const categoryLabel = target === "cat1" ? MOVE_BUTTON_1_LABEL : MOVE_BUTTON_2_LABEL;
      const category = await getCategoryOrFail(interaction.guild, categoryId, categoryLabel);

      await channel.setParent(category.id, {
        lockPermissions: false,
        reason: `Déplacement via bouton msuhez par ${interaction.user.tag}`,
      });

      if (channelRecord) {
        channelRecord.status = target;
        channelRecord.movedToCategoryId = category.id;
        channelRecord.movedAt = new Date().toISOString();
        channelRecord.movedBy = interaction.user.id;
        db.channels[channelId] = channelRecord;
        saveDB(db);
      }

      return interaction.reply({
        content: `Channel déplacé dans **${category.name}** ✅`,
        ephemeral: true,
      });
    }

    if (interaction.isModalSubmit()) {
      const [action, channelId] = interaction.customId.split(":");
      if (action !== "editInfo") return;

      const db = loadDB();
      const record = db.channels[channelId];

      if (!record) {
        return interaction.reply({
          content: "Fiche introuvable dans la base.",
          ephemeral: true,
        });
      }

      if (!canManage(interaction, record)) {
        return interaction.reply({
          content: "Tu n’as pas la permission de modifier cette fiche.",
          ephemeral: true,
        });
      }

      const rawField = interaction.fields.getTextInputValue("champ");
      const newValue = interaction.fields.getTextInputValue("valeur");
      const field = normalizeFieldName(rawField);

      if (!field) {
        return interaction.reply({
          content:
            "Champ inconnu. Champs acceptés : `Nom fiche`, `NOM DS`, `EMAIL DS`, `MDP DS`, `NOM CAZ`, `EMAIL CAZ`, `MDP CAZ`, `USDC ADR`, `STATUT`, `Nom channel`.",
          ephemeral: true,
        });
      }

      const channel = await interaction.guild.channels.fetch(channelId).catch(() => null);

      if (field === "channelDisplayName") {
        record.channelDisplayName = newValue;

        if (channel && channel.type === ChannelType.GuildText) {
          await channel.setName(sanitizeChannelName(newValue), `Nom modifié via msuhez par ${interaction.user.tag}`);
          record.channelName = channel.name;
        }
      } else if (field === "nomFiche") {
        record.nomFiche = newValue;
      } else {
        record.data ??= {};
        record.data[field] = newValue;
      }

      record.updatedAt = new Date().toISOString();
      record.updatedBy = interaction.user.id;

      await editBotFicheMessage(interaction.client, record);

      db.channels[channelId] = record;
      saveDB(db);

      return interaction.reply({
        content: `Info modifiée ✅ Champ : **${FIELD_LABELS[field]}**`,
        ephemeral: true,
      });
    }
  } catch (error) {
    console.error(error);

    const payload = {
      content: `Erreur : ${error.message}`,
      ephemeral: true,
    };

    if (interaction.replied || interaction.deferred) {
      return interaction.followUp(payload).catch(() => {});
    }

    return interaction.reply(payload).catch(() => {});
  }
});

client.login(process.env.DISCORD_TOKEN);
