import config from '../config';
import { Order } from '../models/Order';
import { AWAITING_ADMIN, notifyCustomerCancelled } from '../graphql/resolvers/appHelpers';
import { refundCoinsForOrder } from './coins';

export const ADMIN_CONFIRM_TIMEOUT_REASON = 'انتهت مهلة التأكيد';
export const TRANSFER_REVIEW_TIMEOUT_REASON = 'انتهت مهلة مراجعة التحويل';
const SWEEP_INTERVAL_MS = 30_000;
const MAX_PER_SWEEP = 200;

/**
 * Cancels orders that stayed in AWAITING_ADMIN longer than the timeout (and gives back the coins they used).
 * `extraFilter` narrows the orders (used for the InstaPay / Vodafone Cash review timeout). Returns how many were cancelled.
 */
export const cancelExpiredAwaitingOrders = async (
  timeoutMinutes = config.orders.adminConfirmTimeoutMinutes,
  extraFilter: Record<string, unknown> = {},
  reason = ADMIN_CONFIRM_TIMEOUT_REASON
): Promise<number> => {
  if (timeoutMinutes <= 0) return 0;
  const cutoff = new Date(Date.now() - timeoutMinutes * 60_000);
  let cancelled = 0;
  while (cancelled < MAX_PER_SWEEP) {
    const now = new Date();
    // Atomic per order: an admin confirming at the same moment wins, and the order is no longer matched here.
    const expired = await Order.findOneAndUpdate(
      { orderStatus: AWAITING_ADMIN, createdAt: { $lte: cutoff }, ...extraFilter },
      { $set: { orderStatus: 'CANCELLED', reason, cancelledAt: now, adminRejectedAt: now } },
      { returnDocument: 'after', sort: { createdAt: 1 } }
    );
    if (!expired) break;
    cancelled += 1;
    try {
      await refundCoinsForOrder(expired._id);
      await notifyCustomerCancelled(expired._id, reason, 'adminConfirmTimeout');
    } catch (error) {
      console.warn(`Could not finish cancelling order ${expired.orderId}:`, error instanceof Error ? error.message : error);
    }
  }
  return cancelled;
};

const sweepAll = async (): Promise<void> => {
  const { adminConfirmTimeoutMinutes, transferReviewTimeoutMinutes } = config.orders;
  await cancelExpiredAwaitingOrders(transferReviewTimeoutMinutes, { paymentMethod: { $in: ['INSTAPAY', 'VODAFONE_CASH'] } }, TRANSFER_REVIEW_TIMEOUT_REASON);
  await cancelExpiredAwaitingOrders(adminConfirmTimeoutMinutes);
};

/** Starts the periodic sweep; returns undefined when both timeouts are disabled (= 0). */
export const startAdminConfirmTimeout = (): NodeJS.Timeout | undefined => {
  const { adminConfirmTimeoutMinutes, transferReviewTimeoutMinutes } = config.orders;
  if (adminConfirmTimeoutMinutes <= 0 && transferReviewTimeoutMinutes <= 0) return undefined;
  console.log(`Order timeouts enabled: admin confirmation ${adminConfirmTimeoutMinutes} min, transfer review ${transferReviewTimeoutMinutes} min`);
  let running = false;
  const timer = setInterval(() => {
    if (running) return;
    running = true;
    sweepAll()
      .catch((error) => console.warn('Order timeout sweep failed:', error instanceof Error ? error.message : error))
      .finally(() => { running = false; });
  }, SWEEP_INTERVAL_MS);
  timer.unref();
  return timer;
};
