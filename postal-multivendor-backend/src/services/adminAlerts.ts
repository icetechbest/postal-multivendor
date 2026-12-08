import { User } from '../models/User';
import { sendPushNotification } from './push';

/** Push to every active admin / staff member that has a notification token. Never throws. */
export const alertAdmins = async (title: string, body: string, data: Record<string, string> = {}): Promise<void> => {
  try {
    const staff = await User.find({ role: { $in: ['ADMIN', 'STAFF'] }, isActive: true, notificationToken: { $exists: true, $ne: '' } })
      .select('notificationToken')
      .limit(50)
      .lean();
    const tokens = Array.from(new Set(staff.map((member: any) => member.notificationToken).filter(Boolean)));
    await Promise.all(tokens.map((token) => sendPushNotification(token as string, title, body, data)));
  } catch (error) {
    console.warn('Could not alert admins:', error instanceof Error ? error.message : error);
  }
};

/** Push to one customer (e.g. a support reply). Respects the customer's notification setting. Never throws. */
export const pushToUser = async (userId: unknown, title: string, body: string, data: Record<string, string> = {}): Promise<void> => {
  try {
    const user: any = await User.findById(userId).select('notificationToken isOrderNotification').lean();
    if (user?.notificationToken && user.isOrderNotification !== false) await sendPushNotification(user.notificationToken, title, body, data);
  } catch (error) {
    console.warn('Could not push to user:', error instanceof Error ? error.message : error);
  }
};
