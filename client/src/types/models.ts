export const ITEM_CATEGORIES = [
  'Mobile Phones',
  'Laptops',
  'Bags',
  'Wallets',
  'Keys',
  'Identity Cards',
  'Books',
  'Watches',
  'Electronics',
  'Jewellery',
  'Clothing',
  'Other',
] as const;

export type ItemCategory = (typeof ITEM_CATEGORIES)[number];

export const ITEM_STATUSES = [
  'Available',
  'Potential Match',
  'Verification Pending',
  'Returned',
  'Closed',
] as const;

export type ItemStatus = (typeof ITEM_STATUSES)[number];

export type UserRole = 'user' | 'admin';

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  createdAt: string;
  updatedAt?: string;
}

export interface ContactPreference {
  method: 'in_app' | 'email' | 'phone';
  allowShareAfterVerification: boolean;
}

export interface ItemReport {
  reportId: string;
  type: 'lost' | 'found';
  userId: string;
  itemName: string;
  category: ItemCategory;
  description: string;
  imageUrl: string;
  characteristics: string;
  privateDetails?: string;
  color?: string;
  brand?: string;
  date: string;
  time: string;
  location: string;
  coordinates?: { lat: number; lng: number } | null;
  contactPreference: ContactPreference;
  status: ItemStatus;
  flagged?: boolean;
  flagReason?: string;
  createdAt: string;
  updatedAt?: string;
}

export type MatchLabel = 'High Potential Match' | 'Possible Match' | 'Low Similarity';

export interface MatchRecord {
  matchId: string;
  lostReportId: string;
  foundReportId: string;
  lostUserId: string;
  foundUserId: string;
  matchScore: number;
  label: MatchLabel;
  matchReasons: string[];
  differences: string[];
  status: 'pending' | 'verification_requested' | 'verified' | 'rejected' | 'recovered';
  disputed?: boolean;
  disputeReason?: string;
  createdAt: string;
  updatedAt?: string;
  lostReport?: ItemReport | null;
  foundReport?: ItemReport | null;
}

export interface VerificationRecord {
  verificationId: string;
  matchId: string;
  lostReportId: string;
  foundReportId: string;
  claimantId: string;
  finderId: string;
  questions: string[];
  privateAnswers: string[];
  supportingEvidence?: string;
  attemptCount: number;
  status: 'pending_review' | 'approved' | 'rejected' | 'disputed';
  reviewerNotes?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface NotificationRecord {
  notificationId: string;
  userId: string;
  title: string;
  message: string;
  type: 'match' | 'verification' | 'recovery' | 'system';
  relatedReportId?: string;
  relatedMatchId?: string;
  read: boolean;
  createdAt: string;
}

export interface RecoveryRecord {
  recoveryId: string;
  matchId: string;
  lostReportId: string;
  foundReportId: string;
  claimantId: string;
  finderId: string;
  handoverLocation?: string;
  handoverNotes?: string;
  finderConfirmed: boolean;
  claimantConfirmed: boolean;
  status: 'scheduled' | 'in_progress' | 'completed' | 'cancelled';
  createdAt: string;
  completedAt?: string;
}

export interface GeminiIdentificationResult {
  itemName: string;
  category: ItemCategory;
  color: string;
  brand: string;
  characteristics: string;
  description: string;
  confidenceNote: string;
}
