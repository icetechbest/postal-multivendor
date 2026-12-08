import { AuthContext } from '../../middleware/auth';
import { ValidationError } from '../../utils/errors';
import { audit, requireSuperAdmin } from './adminHelpers';
import { disconnectWhatsApp, getWhatsAppStatus, requestWhatsAppPairing, sendWhatsAppText } from '../../services/whatsappSession';
import { toWhatsAppNumber } from '../../services/notifications';

const present = () => {
  const status = getWhatsAppStatus();
  return { ...status, pairingExpiresAt: status.pairingExpiresAt ? status.pairingExpiresAt.toISOString() : null };
};

/** Admin panel: link a WhatsApp number with a pairing code (no QR), check it, send a test message, unlink it. */
export const adminWhatsappResolvers = {
  Query: {
    whatsappStatus: async (_parent: unknown, _args: unknown, context: AuthContext) => {
      requireSuperAdmin(context);
      return present();
    },
  },
  Mutation: {
    whatsappRequestPairing: async (_parent: unknown, { phone }: { phone: string }, context: AuthContext) => {
      requireSuperAdmin(context);
      try {
        await requestWhatsAppPairing(toWhatsAppNumber(phone));
      } catch (error) {
        throw new ValidationError(error instanceof Error ? error.message : 'Could not start the WhatsApp pairing');
      }
      await audit(context, 'WHATSAPP_PAIRING_REQUESTED', 'Configuration', 'whatsapp', {});
      return present();
    },
    whatsappDisconnect: async (_parent: unknown, _args: unknown, context: AuthContext) => {
      requireSuperAdmin(context);
      await disconnectWhatsApp();
      await audit(context, 'WHATSAPP_DISCONNECTED', 'Configuration', 'whatsapp', {});
      return present();
    },
    whatsappSendTest: async (_parent: unknown, { phone }: { phone: string }, context: AuthContext) => {
      requireSuperAdmin(context);
      try {
        await sendWhatsAppText(toWhatsAppNumber(phone), 'رسالة تجربة من Genie ✅\nTest message from Genie ✅');
      } catch (error) {
        throw new ValidationError(error instanceof Error ? error.message : 'Could not send the test message');
      }
      return true;
    },
  },
};
