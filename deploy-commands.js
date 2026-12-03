require("dotenv").config();
const { REST, Routes, SlashCommandBuilder, PermissionFlagsBits } = require("discord.js");

if (!process.env.DISCORD_TOKEN || !process.env.CLIENT_ID) {
  throw new Error("Configura DISCORD_TOKEN y CLIENT_ID en .env");
}

const commands = [
  new SlashCommandBuilder().setName("balance").setDescription("Consulta tus KawaiiCoins")
    .addUserOption(o => o.setName("usuario").setDescription("Usuario que quieres consultar")),
  new SlashCommandBuilder().setName("daily").setDescription("Reclama tu recompensa diaria"),
  new SlashCommandBuilder().setName("weekly").setDescription("Reclama tu recompensa semanal"),
  new SlashCommandBuilder().setName("work").setDescription("Trabaja para ganar KawaiiCoins"),
  new SlashCommandBuilder().setName("pay").setDescription("Envía KawaiiCoins a otra persona")
    .addUserOption(o => o.setName("usuario").setDescription("Destinatario").setRequired(true))
    .addIntegerOption(o => o.setName("cantidad").setDescription("Cantidad a enviar").setMinValue(1).setRequired(true)),
  new SlashCommandBuilder().setName("leaderboard").setDescription("Top 10 usuarios más ricos"),
  new SlashCommandBuilder().setName("deposit").setDescription("Deposita monedas en el banco")
    .addIntegerOption(o => o.setName("cantidad").setDescription("Cantidad").setMinValue(1).setRequired(true)),
  new SlashCommandBuilder().setName("withdraw").setDescription("Retira monedas del banco")
    .addIntegerOption(o => o.setName("cantidad").setDescription("Cantidad").setMinValue(1).setRequired(true)),
  new SlashCommandBuilder().setName("coinflip").setDescription("Apuesta a cara o cruz")
    .addIntegerOption(o => o.setName("cantidad").setDescription("Apuesta").setMinValue(1).setRequired(true))
    .addStringOption(o => o.setName("eleccion").setDescription("Tu elección").setRequired(true)
      .addChoices({name:"Cara",value:"cara"},{name:"Cruz",value:"cruz"})),
  new SlashCommandBuilder().setName("slots").setDescription("Juega a la tragaperras")
    .addIntegerOption(o => o.setName("cantidad").setDescription("Apuesta").setMinValue(1).setRequired(true)),
  new SlashCommandBuilder().setName("dice").setDescription("Apuesta a un número del 1 al 6")
    .addIntegerOption(o => o.setName("cantidad").setDescription("Apuesta").setMinValue(1).setRequired(true))
    .addIntegerOption(o => o.setName("numero").setDescription("Número elegido").setMinValue(1).setMaxValue(6).setRequired(true)),
  new SlashCommandBuilder().setName("roulette").setDescription("Ruleta europea: rojo, negro, par, impar o número")
    .addIntegerOption(o => o.setName("cantidad").setDescription("Apuesta").setMinValue(1).setRequired(true))
    .addStringOption(o => o.setName("apuesta").setDescription("rojo, negro, par, impar o número 0-36").setRequired(true)),
  new SlashCommandBuilder().setName("rps").setDescription("Piedra, papel o tijera por KawaiiCoins")
    .addIntegerOption(o => o.setName("cantidad").setDescription("Apuesta").setMinValue(1).setRequired(true))
    .addStringOption(o => o.setName("eleccion").setDescription("Tu jugada").setRequired(true)
      .addChoices({name:"Piedra",value:"piedra"},{name:"Papel",value:"papel"},{name:"Tijera",value:"tijera"})),
  new SlashCommandBuilder().setName("blackjack").setDescription("Juega al blackjack contra la banca")
    .addIntegerOption(o => o.setName("cantidad").setDescription("Apuesta").setMinValue(1).setRequired(true)),
  new SlashCommandBuilder().setName("shop").setDescription("Mira la tienda de objetos"),
  new SlashCommandBuilder().setName("buy").setDescription("Compra un objeto de la tienda")
    .addStringOption(o => o.setName("objeto").setDescription("ID del objeto").setRequired(true)
      .addChoices({name:"Insignia rosa (pink_badge)",value:"pink_badge"},{name:"Peluche mágico (plushie)",value:"plushie"},{name:"Corona de sakura (crown)",value:"crown"})),
  new SlashCommandBuilder().setName("inventory").setDescription("Consulta tu inventario"),
  new SlashCommandBuilder().setName("addcoins").setDescription("Añade KawaiiCoins a un usuario")
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addUserOption(o => o.setName("usuario").setDescription("Usuario").setRequired(true))
    .addIntegerOption(o => o.setName("cantidad").setDescription("Cantidad").setMinValue(1).setRequired(true)),
  new SlashCommandBuilder().setName("removecoins").setDescription("Retira KawaiiCoins a un usuario")
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addUserOption(o => o.setName("usuario").setDescription("Usuario").setRequired(true))
    .addIntegerOption(o => o.setName("cantidad").setDescription("Cantidad").setMinValue(1).setRequired(true)),
  new SlashCommandBuilder().setName("setcoins").setDescription("Establece el saldo de un usuario")
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addUserOption(o => o.setName("usuario").setDescription("Usuario").setRequired(true))
    .addIntegerOption(o => o.setName("cantidad").setDescription("Nuevo saldo").setMinValue(0).setRequired(true)),
  new SlashCommandBuilder().setName("reset-economy").setDescription("Reinicia la economía del servidor")
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
].map(c => c.toJSON());

(async () => {
  const rest = new REST({ version: "10" }).setToken(process.env.DISCORD_TOKEN);
  const route = process.env.GUILD_ID
    ? Routes.applicationGuildCommands(process.env.CLIENT_ID, process.env.GUILD_ID)
    : Routes.applicationCommands(process.env.CLIENT_ID);
  await rest.put(route, { body: commands });
  console.log(`Registrados ${commands.length} comandos de LudoBotV2.`);
})().catch(err => { console.error(err); process.exit(1); });
