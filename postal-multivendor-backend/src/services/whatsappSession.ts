import mongoose from 'mongoose';
import pino from 'pino';

// Baileys 7 is an ES module while this server is CommonJS: it is loaded with a dynamic import() (works with 6.x too).
type WASocket = any;
let baileysModule: any = null;
const loadBaileys = async () => {
  if (!baileysModule) baileysModule = await import('@whiskeysockets/baileys');
  const mod = baileysModule;
  const pick = (name: string): any => mod[name] ?? mod.default?.[name];
  return {
    // Baileys 6 is CommonJS (default export = the exports object); Baileys 7 is ESM (default export = the function).
    isV6: typeof mod.default !== 'function',
    makeWASocket: (typeof mod.default === 'function' ? mod.default : mod.default?.default ?? mod.makeWASocket) as (config: any) => WASocket,
    BufferJSON: pick('BufferJSON'),
    Browsers: pick('Browsers'),
    DisconnectReason: pick('DisconnectReason'),
    fetchLatestBaileysVersion: pick('fetchLatestBaileysVersion'),
    initAuthCreds: pick('initAuthCreds'),
    proto: pick('proto'),
  };
};

/**
 * WhatsApp Web session of an ordinary number (linked as a "device" with a pairing code, no QR, no Cloud API).
 * It sends the registration OTP. The login data lives in MongoDB, so a redeploy on Railway keeps the number linked.
 */

export type WhatsAppState = 'disconnected' | 'connecting' | 'pairing' | 'connected';

export interface IWhatsAppStatus {
  state: WhatsAppState;
  phone: string | null;
  pairingCode: string | null;
  pairingExpiresAt: Date | null;
  lastError: string | null;
}

const AUTH_COLLECTION = 'whatsapp_auth';
const PAIRING_TTL_MS = 120_000;
// WHATSAPP_LOG_LEVEL=debug (or trace) prints what the library sends/receives, for troubleshooting in the Railway logs.
const logger = pino({ level: process.env.WHATSAPP_LOG_LEVEL || 'warn' });

let socket: WASocket | null = null;
let manualStop = false;
let reconnectTimer: NodeJS.Timeout | null = null;
let attempts = 0;
let pairingPhone: string | null = null;
let pairingRequested = false;
let startedAt = 0;

const status: IWhatsAppStatus = { state: 'disconnected', phone: null, pairingCode: null, pairingExpiresAt: null, lastError: null };

export const getWhatsAppStatus = (): IWhatsAppStatus => {
  // A pairing code is only valid for a short time: stop showing it afterwards.
  if (status.pairingCode && status.pairingExpiresAt && status.pairingExpiresAt.getTime() < Date.now()) {
    status.pairingCode = null;
    status.pairingExpiresAt = null;
    if (status.state === 'pairing') status.state = 'disconnected';
  }
  return { ...status };
};

export const isWhatsAppConnected = (): boolean => status.state === 'connected' && socket !== null;

// ---------------------------------------------------------------------------
// Auth state stored in MongoDB (same shape as Baileys' multi-file auth state)
// ---------------------------------------------------------------------------
const authCollection = (): any => mongoose.connection.collection(AUTH_COLLECTION);

const readData = async (id: string): Promise<any | null> => {
  const { BufferJSON } = await loadBaileys();
  const doc = await authCollection().findOne({ _id: id });
  return doc ? JSON.parse(doc.value, BufferJSON.reviver) : null;
};
const writeData = async (id: string, data: unknown): Promise<void> => {
  const { BufferJSON } = await loadBaileys();
  await authCollection().updateOne({ _id: id }, { $set: { value: JSON.stringify(data, BufferJSON.replacer) } }, { upsert: true });
};
const removeData = async (id: string): Promise<void> => {
  await authCollection().deleteOne({ _id: id });
};
const clearAuth = async (): Promise<void> => {
  await authCollection().deleteMany({});
};

const useMongoAuthState = async () => {
  const { initAuthCreds, proto } = await loadBaileys();
  const creds: any = (await readData('creds')) || initAuthCreds();
  return {
    state: {
      creds,
      keys: {
        get: async (type: string, ids: string[]) => {
          const data: { [id: string]: any } = {};
          await Promise.all(
            ids.map(async (id) => {
              let value = await readData(`${type}-${id}`);
              if (type === 'app-state-sync-key' && value) value = proto.Message.AppStateSyncKeyData.fromObject(value);
              data[id] = value;
            })
          );
          return data;
        },
        set: async (data: any) => {
          const tasks: Promise<void>[] = [];
          for (const category of Object.keys(data)) {
            for (const id of Object.keys(data[category])) {
              const value = data[category][id];
              tasks.push(value ? writeData(`${category}-${id}`, value) : removeData(`${category}-${id}`));
            }
          }
          await Promise.all(tasks);
        },
      },
    },
    saveCreds: () => writeData('creds', creds),
  };
};

// ---------------------------------------------------------------------------
// Connection
// ---------------------------------------------------------------------------
const digitsOnly = (value: string): string => value.replace(/\D/g, '');

const closeSocket = (): void => {
  if (reconnectTimer) clearTimeout(reconnectTimer);
  reconnectTimer = null;
  if (socket) {
    try {
      socket.ev.removeAllListeners('connection.update');
      socket.ev.removeAllListeners('creds.update');
      socket.end(undefined);
    } catch {
      // already closed
    }
  }
  socket = null;
};

const connect = async (): Promise<void> => {
  closeSocket();
  manualStop = false;
  startedAt = Date.now();
  const { makeWASocket, Browsers, DisconnectReason, fetchLatestBaileysVersion, isV6 } = await loadBaileys();
  const { state, saveCreds } = await useMongoAuthState();
  // Baileys 6 needs the current WhatsApp Web version (downloaded); Baileys 7 uses the version bundled with it.
  // Override with WHATSAPP_FETCH_VERSION=true|false, or pin one with WHATSAPP_WA_VERSION=2,3000,1020000000.
  let version: [number, number, number] | undefined;
  const pinned = (process.env.WHATSAPP_WA_VERSION || '').split(',').map((part) => parseInt(part, 10));
  if (pinned.length === 3 && pinned.every((part) => Number.isFinite(part))) {
    version = pinned as [number, number, number];
  } else if (process.env.WHATSAPP_FETCH_VERSION === 'true' || (process.env.WHATSAPP_FETCH_VERSION !== 'false' && isV6)) {
    try {
      version = (await fetchLatestBaileysVersion()).version;
    } catch {
      version = undefined;
    }
  }
  const sock = makeWASocket({
    ...(version ? { version } : {}),
    auth: state,
    logger,
    printQRInTerminal: false,
    browser: Browsers.ubuntu('Chrome'),
    syncFullHistory: false,
    markOnlineOnConnect: false,
  });
  socket = sock;
  status.state = state.creds.registered ? 'connecting' : status.state === 'pairing' ? 'pairing' : 'connecting';

  sock.ev.on('creds.update', () => {
    void saveCreds().catch((error) => console.warn('WhatsApp: could not save the session:', error instanceof Error ? error.message : error));
  });

  sock.ev.on('connection.update', async (update: any) => {
    if (sock !== socket) return; // an old socket
    const { connection, lastDisconnect, qr } = update;

    // The socket is ready to be linked: ask for the pairing code of the phone number (instead of showing a QR).
    if (qr && !state.creds.registered && pairingPhone && !pairingRequested) {
      pairingRequested = true;
      try {
        const code = await sock.requestPairingCode(pairingPhone);
        status.pairingCode = code?.match(/.{1,4}/g)?.join('-') || code;
        status.pairingExpiresAt = new Date(Date.now() + PAIRING_TTL_MS);
        status.state = 'pairing';
        status.lastError = null;
      } catch (error) {
        status.lastError = error instanceof Error ? error.message : 'Could not get a pairing code';
        status.state = 'disconnected';
        pairingRequested = false;
        closeSocket();
      }
    }

    if (connection === 'open') {
      attempts = 0;
      pairingPhone = null;
      pairingRequested = false;
      status.state = 'connected';
      status.pairingCode = null;
      status.pairingExpiresAt = null;
      status.lastError = null;
      status.phone = sock.user?.id ? digitsOnly(sock.user.id.split(':')[0].split('@')[0]) : status.phone;
      console.log(`WhatsApp session connected (${status.phone})`);
    }

    if (connection === 'close') {
      const code = (lastDisconnect?.error as any)?.output?.statusCode as number | undefined;
      socket = null;
      if (manualStop) return;
      if (code === DisconnectReason.loggedOut) {
        // The number was unlinked from the phone: forget the session.
        await clearAuth().catch(() => undefined);
        status.state = 'disconnected';
        status.phone = null;
        status.pairingCode = null;
        status.lastError = 'The device was unlinked from WhatsApp';
        return;
      }
      // Another server instance (e.g. the previous Railway deploy still running) took over the same number:
      // reconnecting would start a fight where each one kicks the other out, so stay disconnected.
      if (code === DisconnectReason.connectionReplaced) {
        status.state = 'disconnected';
        status.lastError = 'This number is being used by another server instance. It will reconnect after the next restart';
        return;
      }
      const registered = state.creds.registered || status.state === 'connected';
      // Linking in progress: WhatsApp restarts the connection once the code is entered (restartRequired).
      if (code === DisconnectReason.restartRequired) {
        // Give the session a moment to be saved before it is loaded again.
        await new Promise((resolve) => setTimeout(resolve, 1500));
        void connect().catch((error) => console.warn('WhatsApp reconnect failed:', error instanceof Error ? error.message : error));
        return;
      }
      if (!registered) {
        // The pairing code expired or the attempt failed: the admin asks for a new code.
        status.state = 'disconnected';
        status.pairingCode = null;
        status.lastError = status.lastError || 'The pairing code expired. Request a new one';
        return;
      }
      status.state = 'connecting';
      attempts += 1;
      const delay = Math.min(60_000, 2_000 * 2 ** Math.min(attempts, 5));
      reconnectTimer = setTimeout(() => {
        void connect().catch((error) => console.warn('WhatsApp reconnect failed:', error instanceof Error ? error.message : error));
      }, delay);
    }
  });
};

/** Link a number: starts a clean session and returns once the pairing code is ready (or the attempt failed). */
export const requestWhatsAppPairing = async (rawPhone: string): Promise<IWhatsAppStatus> => {
  const phone = digitsOnly(rawPhone);
  if (phone.length < 8 || phone.length > 15) throw new Error('Enter the WhatsApp number with the country code, e.g. 201012345678');
  closeSocket();
  manualStop = true; // the old session must not reconnect while we replace it
  await clearAuth();
  pairingPhone = phone;
  pairingRequested = false;
  status.state = 'connecting';
  status.phone = null;
  status.pairingCode = null;
  status.pairingExpiresAt = null;
  status.lastError = null;
  await connect();
  // Wait (up to ~25 s) for the code so the admin panel can show it straight away.
  const deadline = Date.now() + 25_000;
  while (Date.now() < deadline && !status.pairingCode && !status.lastError) await new Promise((resolve) => setTimeout(resolve, 400));
  if (!status.pairingCode && !status.lastError) status.lastError = 'WhatsApp did not answer in time. Try again';
  return getWhatsAppStatus();
};

/** Called when the server starts: reconnects a number that was linked before. */
export const startWhatsAppSession = async (): Promise<void> => {
  try {
    const creds = await readData('creds');
    if (!creds?.registered) return;
    status.phone = creds.me?.id ? digitsOnly(String(creds.me.id).split(':')[0].split('@')[0]) : null;
    await connect();
  } catch (error) {
    console.warn('WhatsApp session could not start:', error instanceof Error ? error.message : error);
  }
};

export const stopWhatsAppSession = (): void => {
  manualStop = true;
  closeSocket();
};

/** Unlinks the number (logs the device out of WhatsApp and removes the saved session). */
export const disconnectWhatsApp = async (): Promise<void> => {
  manualStop = true;
  const active = socket;
  try {
    if (active && status.state === 'connected') await active.logout();
  } catch {
    // the phone may already have removed the device
  }
  closeSocket();
  await clearAuth();
  pairingPhone = null;
  pairingRequested = false;
  Object.assign(status, { state: 'disconnected', phone: null, pairingCode: null, pairingExpiresAt: null, lastError: null });
};

/** Sends a text message to a number given with its country code (digits only). Throws when it cannot be delivered. */
const describeError = (error: unknown): string => {
  const anyError = error as any;
  const code = anyError?.output?.statusCode ?? anyError?.data?.statusCode;
  const detail = anyError?.data ? ` ${JSON.stringify(anyError.data).slice(0, 200)}` : '';
  return `${error instanceof Error ? error.message : String(error)}${code ? ` [${code}]` : ''}${detail}`;
};

export const sendWhatsAppText = async (phone: string, text: string): Promise<void> => {
  if (!socket || status.state !== 'connected') throw new Error('The WhatsApp session is not connected');
  const digits = digitsOnly(phone);
  let jid = `${digits}@s.whatsapp.net`;
  try {
    // onWhatsApp wants the plain number (digits only), not a JID. It is only a courtesy check: if it fails we still try to send.
    const lookup = await socket.onWhatsApp(digits);
    const target = lookup?.[0];
    if (target && target.exists === false) throw new Error('This number is not on WhatsApp');
    if (target?.jid) jid = target.jid;
  } catch (error) {
    if (error instanceof Error && error.message === 'This number is not on WhatsApp') throw error;
    console.warn(`WhatsApp lookup failed for ${digits}: ${describeError(error)}`);
  }
  try {
    await socket.sendMessage(jid, { text });
  } catch (error) {
    console.error(`WhatsApp send to ${jid} failed:`, error);
    throw new Error(`WhatsApp send failed: ${describeError(error)}`);
  }
};

export const whatsappUptimeSeconds = (): number => (isWhatsAppConnected() ? Math.round((Date.now() - startedAt) / 1000) : 0);
