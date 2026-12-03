require("dotenv").config();
const fs = require("node:fs");
const path = require("node:path");
const Database = require("better-sqlite3");
const { Client, GatewayIntentBits, EmbedBuilder, PermissionFlagsBits } = require("discord.js");
const config = require("./config.json");

if (!process.env.DISCORD_TOKEN) throw new Error("Falta DISCORD_TOKEN en .env");

const db = new Database(path.join(__dirname, "data.sqlite"));
db.pragma("journal_mode = WAL");
db.exec(`
CREATE TABLE IF NOT EXISTS users (
  guild_id TEXT NOT NULL, user_id TEXT NOT NULL,
  wallet INTEGER NOT NULL DEFAULT 0, bank INTEGER NOT NULL DEFAULT 0,
  daily_at INTEGER NOT NULL DEFAULT 0, weekly_at INTEGER NOT NULL DEFAULT 0,
  work_at INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (guild_id, user_id)
);
CREATE TABLE IF NOT EXISTS inventory (
  guild_id TEXT NOT NULL, user_id TEXT NOT NULL, item_id TEXT NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (guild_id, user_id, item_id)
);
CREATE TABLE IF NOT EXISTS transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT, guild_id TEXT NOT NULL,
  user_id TEXT NOT NULL, kind TEXT NOT NULL, amount INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
`);

const client = new Client({ intents: [GatewayIntentBits.Guilds] });
const money = n => `${Number(n).toLocaleString("es-ES")} ${config.currencySymbol || "KC"}`;
const now = () => Date.now();

const getUser = db.prepare("SELECT * FROM users WHERE guild_id=? AND user_id=?");
const ensureUser = db.prepare("INSERT OR IGNORE INTO users (guild_id,user_id,wallet) VALUES (?,?,?)");
function account(guildId, userId) {
  ensureUser.run(guildId, userId, config.startingBalance ?? 500);
  return getUser.get(guildId, userId);
}
const logTx = db.prepare("INSERT INTO transactions (guild_id,user_id,kind,amount,created_at) VALUES (?,?,?,?,?)");
function changeWallet(guildId, userId, delta, kind) {
  account(guildId, userId);
  db.prepare("UPDATE users SET wallet=wallet+? WHERE guild_id=? AND user_id=?").run(delta, guildId, userId);
  logTx.run(guildId, userId, kind, delta, now());
  return account(guildId, userId);
}
function isAdmin(interaction) {
  return interaction.memberPermissions?.has(PermissionFlagsBits.Administrator) ||
    (config.adminRoleIds || []).some(id => interaction.member?.roles?.cache?.has(id));
}
function rand(min, max) { return Math.floor(Math.random() * (max - min + 1)) + min; }
function cooldownRemaining(last, duration) { return Math.max(0, duration - (now() - last)); }
function durationText(ms) {
  const mins = Math.ceil(ms / 60000);
  return mins >= 60 ? `${Math.floor(mins/60)}h ${mins%60}m` : `${mins}m`;
}
async function reply(interaction, content, ephemeral = true) {
  return interaction.reply({ content, ephemeral });
}
function getBet(interaction) {
  const amount = interaction.options.getInteger("cantidad");
  if (!Number.isSafeInteger(amount) || amount < 1) throw new Error("La apuesta debe ser mayor que cero.");
  if (amount > (config.maxBet || 10000)) throw new Error(`La apuesta máxima es ${money(config.maxBet || 10000)}.`);
  const user = account(interaction.guildId, interaction.user.id);
  if (user.wallet < amount) throw new Error(`No tienes suficiente saldo. Tienes ${money(user.wallet)}.`);
  return amount;
}
function cardValue(card) { return card === "A" ? 11 : ["K","Q","J"].includes(card) ? 10 : Number(card); }
function drawHand() { return Array.from({length:2}, () => ["A","2","3","4","5","6","7","8","9","10","J","Q","K"][rand(0,12)]); }
function handValue(hand) {
  let total = hand.reduce((s,c) => s + cardValue(c), 0);
  let aces = hand.filter(c => c === "A").length;
  while (total > 21 && aces--) total -= 10;
  return total;
}

client.once("ready", () => console.log(`🌸 ${client.user.tag} está listo. Economía: KawaiiCoins.`));

client.on("interactionCreate", async interaction => {
  if (!interaction.isChatInputCommand() || !interaction.guildId) return;
  const guildId = interaction.guildId, userId = interaction.user.id;
  try {
    account(guildId, userId);
    const cmd = interaction.commandName;

    if (cmd === "balance") {
      const target = interaction.options.getUser("usuario") || interaction.user;
      const a = account(guildId, target.id);
      return reply(interaction, `🌸 **Saldo de ${target.username}**\n💰 Cartera: **${money(a.wallet)}**\n🏦 Banco: **${money(a.bank)}**\n✨ Patrimonio: **${money(a.wallet+a.bank)}**`, false);
    }

    if (cmd === "daily" || cmd === "weekly" || cmd === "work") {
      const a = account(guildId, userId);
      const field = cmd === "daily" ? "daily_at" : cmd === "weekly" ? "weekly_at" : "work_at";
      const wait = cmd === "daily" ? (config.dailyCooldownHours || 24)*3600000 :
        cmd === "weekly" ? (config.weeklyCooldownHours || 168)*3600000 :
        (config.workCooldownMinutes || 30)*60000;
      const left = cooldownRemaining(a[field], wait);
      if (left > 0) return reply(interaction, `⏳ Ya has usado este comando. Vuelve en **${durationText(left)}**.`);
      const amount = cmd === "daily" ? config.dailyReward || 250 :
        cmd === "weekly" ? config.weeklyReward || 1500 : rand(config.workMin || 50, config.workMax || 180);
      db.prepare(`UPDATE users SET ${field}=?, wallet=wallet+? WHERE guild_id=? AND user_id=?`).run(now(), amount, guildId, userId);
      logTx.run(guildId, userId, cmd, amount, now());
      return reply(interaction, `🌸 ${cmd === "work" ? "Has terminado tu trabajo" : "Recompensa reclamada"} y has ganado **${money(amount)}**.\n💰 Saldo: **${money(account(guildId,userId).wallet)}**`, false);
    }

    if (cmd === "pay") {
      const target = interaction.options.getUser("usuario");
      const amount = interaction.options.getInteger("cantidad");
      if (target.bot || target.id === userId) return reply(interaction, "No puedes enviarte monedas a ti mismo ni a bots.");
      if (amount > (config.maxBet || 10000)*10) return reply(interaction, "La cantidad supera el límite por transferencia.");
      const transfer = db.transaction(() => {
        const sender = account(guildId,userId);
        if (sender.wallet < amount) throw new Error("No tienes suficientes KawaiiCoins.");
        changeWallet(guildId,userId,-amount,"transfer_sent");
        changeWallet(guildId,target.id,amount,"transfer_received");
      });
      transfer();
      return reply(interaction, `💌 Has enviado **${money(amount)}** a **${target.username}**.`, false);
    }

    if (cmd === "leaderboard") {
      const rows = db.prepare("SELECT user_id,wallet,bank FROM users WHERE guild_id=? ORDER BY wallet+bank DESC LIMIT 10").all(guildId);
      const lines = rows.map((r,i) => `**${i+1}.** <@ ${r.user_id}> — ${money(r.wallet+r.bank)}`.replace("<@ ", "<@"));
      return reply(interaction, `🏆 **Ranking KawaiiCoins**\n${lines.join("\n") || "Todavía no hay datos."}`, false);
    }

    if (cmd === "deposit" || cmd === "withdraw") {
      if (config.bankEnabled === false) return reply(interaction, "El banco está desactivado.");
      const amount = interaction.options.getInteger("cantidad");
      const a = account(guildId,userId);
      const source = cmd === "deposit" ? a.wallet : a.bank;
      if (source < amount) return reply(interaction, "No tienes suficiente saldo en esa cuenta.");
      const field = cmd === "deposit" ? "wallet" : "bank";
      const other = cmd === "deposit" ? "bank" : "wallet";
      db.prepare(`UPDATE users SET ${field}=${field}-?, ${other}=${other}+? WHERE guild_id=? AND user_id=?`).run(amount,amount,guildId,userId);
      logTx.run(guildId,userId,cmd,amount,now());
      return reply(interaction, `🏦 Operación completada: **${money(amount)}** ${cmd === "deposit" ? "depositados" : "retirados"}.`, false);
    }

    if (cmd === "coinflip") {
      const amount = getBet(interaction), choice = interaction.options.getString("eleccion");
      const result = Math.random() < .5 ? "cara" : "cruz";
      const win = choice === result;
      changeWallet(guildId,userId,win ? amount : -amount,"coinflip");
      return reply(interaction, `🪙 Ha salido **${result}**. ${win ? `¡Ganaste ${money(amount)}!` : `Has perdido ${money(amount)}.`}\n💰 Saldo: **${money(account(guildId,userId).wallet)}**`, false);
    }

    if (cmd === "slots") {
      const amount = getBet(interaction);
      const symbols = ["🍒","🍋","🍇","⭐","💎"];
      const spin = Array.from({length:3}, () => symbols[rand(0,symbols.length-1)]);
      const payout = spin.every(s=>s===spin[0]) ? amount*5 : new Set(spin).size===2 ? amount*2 : 0;
      changeWallet(guildId,userId,payout-amount,"slots");
      return reply(interaction, `🎰 **[ ${spin.join(" | ")} ]**\n${payout ? `¡Premio: ${money(payout)}!` : `Sin premio. Pierdes ${money(amount)}.`}\n${payout ? "Ganancia neta" : "Saldo"}: **${money(payout-amount)}**`, false);
    }

    if (cmd === "dice") {
      const amount = getBet(interaction), guess = interaction.options.getInteger("numero"), result = rand(1,6);
      const payout = guess===result ? amount*5 : 0;
      changeWallet(guildId,userId,payout-amount,"dice");
      return reply(interaction, `🎲 Salió **${result}**. ${payout ? `¡Acertaste! Premio ${money(payout)}.` : `No acertaste. Pierdes ${money(amount)}.`}`, false);
    }

    if (cmd === "roulette") {
      const amount = getBet(interaction);
      const bet = interaction.options.getString("apuesta").toLowerCase().trim();
      const n = rand(0,36), color = n===0 ? "verde" : ([1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36].includes(n) ? "rojo" : "negro");
      let multiplier = 0;
      if (["rojo","negro"].includes(bet) && bet===color) multiplier=2;
      else if (bet==="par" && n!==0 && n%2===0) multiplier=2;
      else if (bet==="impar" && n%2===1) multiplier=2;
      else if (/^(?:[0-9]|[12][0-9]|3[0-6])$/.test(bet) && Number(bet)===n) multiplier=36;
      const payout = amount*multiplier;
      changeWallet(guildId,userId,payout-amount,"roulette");
      return reply(interaction, `🎡 Salió **${n} (${color})**. ${payout ? `¡Premio ${money(payout)}!` : `Sin premio: -${money(amount)}.`}`, false);
    }

    if (cmd === "rps") {
      const amount = getBet(interaction), choice = interaction.options.getString("eleccion");
      const bot = ["piedra","papel","tijera"][rand(0,2)];
      const win = (choice==="piedra"&&bot==="tijera") || (choice==="papel"&&bot==="piedra") || (choice==="tijera"&&bot==="papel");
      const draw = choice===bot, delta = draw ? 0 : win ? amount : -amount;
      if (delta) changeWallet(guildId,userId,delta,"rps");
      return reply(interaction, `✊ Tú: **${choice}** · Bot: **${bot}**\n${draw ? "¡Empate! Se devuelve tu apuesta." : win ? `¡Ganaste ${money(amount)}!` : `Perdiste ${money(amount)}.`}`, false);
    }

    if (cmd === "blackjack") {
      const amount = getBet(interaction);
      const player = drawHand(), dealer = drawHand();
      while (handValue(dealer)<17) dealer.push(["A","2","3","4","5","6","7","8","9","10","J","Q","K"][rand(0,12)]);
      const p=handValue(player), d=handValue(dealer);
      const win = p<=21 && (d>21 || p>d), draw = p===d;
      const blackjack = p===21 && player.length===2 && !(d===21 && dealer.length===2);
      const payout = blackjack ? Math.floor(amount*2.5) : win ? amount*2 : 0;
      changeWallet(guildId,userId,draw ? 0 : payout-amount,"blackjack");
      return reply(interaction, `🃏 **Tu mano:** ${player.join(" · ")} (**${p}**)\n**Banca:** ${dealer.join(" · ")} (**${d}**)\n${draw ? "Empate: apuesta devuelta." : payout ? `¡Victoria! Premio ${money(payout)}.` : `Derrota: -${money(amount)}.`}`, false);
    }

    if (cmd === "shop") {
      const lines = (config.shop||[]).map(x=>`• **${x.name}** — ${money(x.price)} · ID: \`${x.id}\`\n  ${x.description}`);
      return reply(interaction, `🛍️ **Tienda Kawaii**\n${lines.join("\n") || "Tienda vacía."}\nCompra con \`/buy objeto:<id>\`.`, false);
    }

    if (cmd === "buy") {
      const id = interaction.options.getString("objeto");
      const item = (config.shop||[]).find(x=>x.id===id);
      if (!item) return reply(interaction, "Ese objeto no existe.");
      const tx = db.transaction(() => {
        const a = account(guildId,userId);
        if (a.wallet < item.price) throw new Error("No tienes suficientes KawaiiCoins.");
        changeWallet(guildId,userId,-item.price,"shop_purchase");
        db.prepare("INSERT INTO inventory (guild_id,user_id,item_id,quantity) VALUES (?,?,?,1) ON CONFLICT(guild_id,user_id,item_id) DO UPDATE SET quantity=quantity+1").run(guildId,userId,id);
      });
      tx();
      return reply(interaction, `🎀 Has comprado **${item.name}** por ${money(item.price)}.`, false);
    }

    if (cmd === "inventory") {
      const rows = db.prepare("SELECT item_id,quantity FROM inventory WHERE guild_id=? AND user_id=? AND quantity>0").all(guildId,userId);
      const lines = rows.map(r => {
        const item=(config.shop||[]).find(x=>x.id===r.item_id);
        return `• **${item?.name || r.item_id}** × ${r.quantity}`;
      });
      return reply(interaction, `🎒 **Inventario de ${interaction.user.username}**\n${lines.join("\n") || "Tu inventario está vacío."}`, false);
    }

    if (["addcoins","removecoins","setcoins","reset-economy"].includes(cmd)) {
      if (!isAdmin(interaction)) return reply(interaction, "Solo los administradores pueden usar este comando.");
      if (cmd==="reset-economy") {
        db.transaction(() => {
          db.prepare("DELETE FROM users WHERE guild_id=?").run(guildId);
          db.prepare("DELETE FROM inventory WHERE guild_id=?").run(guildId);
          db.prepare("DELETE FROM transactions WHERE guild_id=?").run(guildId);
        })();
        return reply(interaction, "♻️ Economía reiniciada. Se han borrado saldos, inventarios e historial de este servidor.");
      }
      const target=interaction.options.getUser("usuario"), amount=interaction.options.getInteger("cantidad");
      const a=account(guildId,target.id);
      if (cmd==="setcoins") {
        db.prepare("UPDATE users SET wallet=? WHERE guild_id=? AND user_id=?").run(amount,guildId,target.id);
        logTx.run(guildId,target.id,"admin_set",amount-a.wallet,now());
      } else {
        const delta=cmd==="addcoins" ? amount : -amount;
        if (delta<0 && a.wallet<amount) return reply(interaction,"Ese usuario no tiene tantas monedas en su cartera.");
        changeWallet(guildId,target.id,delta,"admin_"+cmd);
      }
      return reply(interaction, `🛠️ Saldo actualizado para **${target.username}**: **${money(account(guildId,target.id).wallet)}**.`, false);
    }
  } catch (error) {
    console.error(error);
    if (interaction.replied || interaction.deferred) {
      return interaction.followUp({content: `❌ ${error.message || "Ha ocurrido un error."}`,ephemeral:true}).catch(()=>{});
    }
    return reply(interaction, `❌ ${error.message || "Ha ocurrido un error."}`);
  }
});

client.on("error", err => console.error("Discord client error:",err));
process.on("unhandledRejection", err => console.error("Unhandled rejection:",err));
client.login(process.env.DISCORD_TOKEN);
