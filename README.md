# 🌸 LudoBotV2 — KawaiiCoins

Bot de Discord con economía virtual, banco, tienda, inventario, recompensas, administración y minijuegos. **KawaiiCoins (KC) son monedas ficticias sin valor monetario real**: no hay depósitos, retiros ni premios de dinero real.

## Requisitos
- Node.js 20 o superior.
- Aplicación y bot creados en https://discord.com/developers/applications.

## Instalación
1. Descarga/clona este repositorio.
2. Instala dependencias: `npm install`.
3. Copia `.env.example` a `.env` y rellena:
   - `DISCORD_TOKEN`: token del bot.
   - `CLIENT_ID`: Application ID.
   - `GUILD_ID`: ID de tu servidor para registrar comandos de prueba rápidamente (opcional; si se omite, se registran globalmente).
4. En OAuth2 > URL Generator invita al bot con scopes `bot` y `applications.commands`. Solo necesita permisos básicos para ver canales y enviar mensajes.
5. Registra los comandos: `npm run commands`.
6. Arranca: `npm start`.

## Comandos de economía
- `/balance [usuario]`, `/daily`, `/weekly`, `/work`, `/pay usuario cantidad`
- `/leaderboard`
- `/deposit cantidad`, `/withdraw cantidad`
- `/shop`, `/buy objeto`, `/inventory`

## Juegos
- `/coinflip cantidad eleccion`
- `/slots cantidad`
- `/blackjack cantidad` (mano automática contra la banca)
- `/roulette cantidad apuesta` (rojo, negro, par, impar o número 0–36)
- `/dice cantidad numero`
- `/rps cantidad eleccion`

Las ganancias y pérdidas usan exclusivamente KawaiiCoins virtuales. La apuesta máxima se configura en `config.json`.

## Administración
- `/addcoins usuario cantidad`
- `/removecoins usuario cantidad`
- `/setcoins usuario cantidad`
- `/reset-economy` — borra saldos, inventarios e historial del servidor.

Estos comandos requieren Administrador; también puedes definir roles autorizados en `adminRoleIds` de `config.json`. Discord puede ocultar los comandos de administración a usuarios sin permisos.

## Configuración
Edita `config.json` para cambiar recompensas, cooldowns, límites de apuestas, saldo inicial, banco y catálogo. El almacenamiento SQLite se crea automáticamente en `data.sqlite`.

## Seguridad
- Nunca subas `.env`, tokens ni la base de datos. `.gitignore` ya los excluye.
- Si el token se filtra, regénéralo en Discord Developer Portal.
- Haz copias de seguridad de `data.sqlite`.
- Prueba en un servidor privado antes de abrirlo al público.
