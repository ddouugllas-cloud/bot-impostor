require("dotenv").config();
const { Client, GatewayIntentBits, REST, Routes, SlashCommandBuilder } = require("discord.js");

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildVoiceStates],
});

const commands = [
  new SlashCommandBuilder()
    .setName("impostor")
    .setDescription("Sorteia 1 impostor na call e manda os papéis no privado")
    .addChannelOption(opt =>
      opt
        .setName("canal")
        .setDescription("Canal de voz onde estão os jogadores")
        .setRequired(true)
    )
    .toJSON(),
];

const rest = new REST({ version: "10" }).setToken(process.env.DISCORD_TOKEN);

// Cooldown simples por canal (evita spam de rodadas seguidas)
const cooldown = new Map(); // key: guildId:channelId -> timestamp
const COOLDOWN_MS = 10_000; // 10s

client.once("ready", async () => {
  console.log(`✅ Bot online como ${client.user.tag}`);

  await rest.put(
    Routes.applicationGuildCommands(process.env.CLIENT_ID, process.env.GUILD_ID),
    { body: commands }
  );

  console.log("✅ Comando /impostor registrado");
});

client.on("interactionCreate", async interaction => {
  if (!interaction.isChatInputCommand()) return;
  if (interaction.commandName !== "impostor") return;

  // responde rápido para não dar "o aplicativo não respondeu"
  await interaction.deferReply({ flags: 64 });

  const canal = interaction.options.getChannel("canal");

  if (!canal || canal.type !== 2) {
    return interaction.editReply("❌ Escolha um **canal de voz** válido.");
  }

  const key = `${interaction.guildId}:${canal.id}`;
  const last = cooldown.get(key) ?? 0;
  const now = Date.now();
  const remaining = COOLDOWN_MS - (now - last);

  if (remaining > 0) {
    const secs = Math.ceil(remaining / 1000);
    return interaction.editReply(`⏳ Espera **${secs}s** antes de iniciar outra rodada.`);
  }

  const membros = [...canal.members.values()].filter(m => !m.user.bot);

  if (membros.length < 2) {
    return interaction.editReply("❌ Precisa de pelo menos **2 pessoas** no canal de voz.");
  }

  // marca cooldown
  cooldown.set(key, now);

  // sorteio
  const impostor = membros[Math.floor(Math.random() * membros.length)];

  let dmFails = 0;

  for (const m of membros) {
    try {
      if (m.id === impostor.id) {
        await m.send("😈 **Você é o IMPOSTOR!**\nFinge bem e não deixa ninguém perceber 👀");
      } else {
        await m.send("✅ **Você é TRIPULANTE!**\nDescubra quem é o impostor 😤");
      }
    } catch {
      dmFails++;
    }
  }

  // mensagem final (só pra quem digitou o comando)
  const resumo =
    `🎭 Rodada iniciada!\n` +
    `👥 Jogadores: **${membros.length}** | 😈 Impostor: **1**\n` +
    `📩 Papéis enviados no privado.` +
    (dmFails ? `\n⚠️ **${dmFails}** pessoa(s) estão com DM bloqueada.` : "");

  await interaction.editReply(resumo);
});

client.login(process.env.DISCORD_TOKEN);
