import crypto from 'node:crypto';
import { getFirestoreAdmin } from '../config/firebase.js';
import { NotificationRecord } from '../types/models.js';

interface CreateNotificationInput {
  userId: string;
  title: string;
  message: string;
  type: NotificationRecord['type'];
  relatedReportId?: string;
  relatedMatchId?: string;
}

export async function createNotification(
  input: CreateNotificationInput
): Promise<NotificationRecord> {
  const db = getFirestoreAdmin();
  const notificationId = crypto.randomUUID();
  const record: NotificationRecord = {
    notificationId,
    userId: input.userId,
    title: input.title,
    message: input.message,
    type: input.type,
    relatedReportId: input.relatedReportId,
    relatedMatchId: input.relatedMatchId,
    read: false,
    createdAt: new Date().toISOString(),
  };

  await db.collection('notifications').doc(notificationId).set(record);
  return record;
}
