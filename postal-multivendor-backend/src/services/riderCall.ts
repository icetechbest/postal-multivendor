import { Order } from '../models/Order';
import { notifyRiderOrderReady, publishOrderUpdate, publishRiderAssignment, publishZoneOrder } from '../graphql/resolvers/appHelpers';

const SWEEP_INTERVAL_MS = 30_000;
const MAX_PER_SWEEP = 100;

/**
 * Safety net for AUTO_CALL_RIDER_AFTER_MINUTES (off by default): a rider the admin reserved is normally called by the
 * restaurant ("ready"). If the restaurant forgets, the rider is called this many minutes after the order was accepted,
 * so a customer never waits on a rider nobody called.
 */
export const callOverdueReservedRiders = async (afterMinutes: number): Promise<number> => {
  if (!(afterMinutes > 0)) return 0;
  const cutoff = new Date(Date.now() - afterMinutes * 60_000);
  let called = 0;
  while (called < MAX_PER_SWEEP) {
    const now = new Date();
    // Atomic: the restaurant's "ready" at the same moment wins and the order no longer matches here.
    const order = await Order.findOneAndUpdate(
      { riderHeld: true, orderStatus: 'ACCEPTED', acceptedAt: { $lte: cutoff } },
      { $set: { riderHeld: false, orderStatus: 'ASSIGNED', riderAssignedAt: now, assignedAt: now, readyAt: now } },
      { returnDocument: 'after', sort: { acceptedAt: 1 } }
    );
    if (!order) break;
    called += 1;
    try {
      await publishOrderUpdate(order._id, 'riderAutoCall');
      if (order.rider) await publishRiderAssignment(order._id, order.rider, 'new');
      await publishZoneOrder(order._id, 'remove');
      await notifyRiderOrderReady(order._id);
    } catch (error) {
      console.warn(`Could not call the rider for order ${order.orderId}:`, error instanceof Error ? error.message : error);
    }
  }
  return called;
};

export const startRiderAutoCall = (): NodeJS.Timeout | undefined => {
  const minutes = Math.max(0, parseInt(process.env.AUTO_CALL_RIDER_AFTER_MINUTES || '0', 10) || 0);
  if (minutes <= 0) return undefined;
  console.log(`Reserved riders are called automatically ${minutes} minute(s) after acceptance`);
  let running = false;
  const timer = setInterval(() => {
    if (running) return;
    running = true;
    callOverdueReservedRiders(minutes)
      .catch((error) => console.warn('Rider auto-call sweep failed:', error instanceof Error ? error.message : error))
      .finally(() => { running = false; });
  }, SWEEP_INTERVAL_MS);
  timer.unref();
  return timer;
};
