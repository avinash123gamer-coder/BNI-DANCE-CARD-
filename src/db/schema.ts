import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

export interface PersonalInformation {
  introduction?: string;
}

export interface BusinessInformation {
  companyName?: string;
  businessCategory?: string;
  yearsInBusiness?: string;
  officeLocation?: string;
  previousExperience?: string;
  chapterName?: string;
  designation?: string;
  website?: string;
}

export interface FamilyInformation {
  fatherName?: string;
  motherName?: string;
  spouseName?: string;
  childrenNames?: string;
}

export interface PersonalInterests {
  hobbies?: string;
  burningDesire?: string;
  keyToSuccess?: string;
  unknownFact?: string;
}

export interface ContactSphereEntry {
  category: string;
  name?: string;
}

export interface ProfessionalProfile {
  professionalGoal?: string;
  accomplishments?: string;
  activitiesInterests?: string;
  networks?: string;
  skills?: string[];
  strengths?: string[];
  topCustomers?: string[];
}

export interface NetworkingInformation {
  contactSphere?: ContactSphereEntry[];
  specificReferrals?: string;
  targetConnections?: string;
  helpfulIntroductions?: string;
  officeAddress?: string;
  contactMobile?: string;
  contactEmail?: string;
}

export const profiles = pgTable(
  'profiles',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    firebaseUid: text('firebase_uid').unique(),
    fullName: text('full_name').notNull(),
    email: text('email').notNull().unique(),
    mobile: text('mobile').notNull().default(''),
    passwordHash: text('password_hash'),
    avatarUrl: text('avatar_url'),
    role: text('role').notNull().default('member'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => ({
    emailIdx: index('profiles_email_idx').on(table.email),
    firebaseUidIdx: index('profiles_firebase_uid_idx').on(table.firebaseUid),
  }),
);

export const sessions = pgTable(
  'sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: timestamp('expires_at').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => ({
    userIdx: index('sessions_user_idx').on(table.userId),
  }),
);

export const passwordResets = pgTable('password_resets', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id')
    .notNull()
    .references(() => profiles.id, { onDelete: 'cascade' }),
  tokenHash: text('token_hash').notNull().unique(),
  expiresAt: timestamp('expires_at').notNull(),
  usedAt: timestamp('used_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const danceCards = pgTable(
  'dance_cards',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    profilePhotoAssetId: uuid('profile_photo_asset_id'),
    profilePhotoUrl: text('profile_photo_url'),
    personalInformation: jsonb('personal_information')
      .$type<PersonalInformation>()
      .notNull()
      .default({}),
    businessInformation: jsonb('business_information')
      .$type<BusinessInformation>()
      .notNull()
      .default({}),
    familyInformation: jsonb('family_information')
      .$type<FamilyInformation>()
      .notNull()
      .default({}),
    personalInterests: jsonb('personal_interests')
      .$type<PersonalInterests>()
      .notNull()
      .default({}),
    professionalProfile: jsonb('professional_profile')
      .$type<ProfessionalProfile>()
      .notNull()
      .default({ skills: [], strengths: [], topCustomers: [] }),
    networkingInformation: jsonb('networking_information')
      .$type<NetworkingInformation>()
      .notNull()
      .default({ contactSphere: [] }),
    status: text('status').notNull().default('draft'),
    editCount: integer('edit_count').notNull().default(0),
    maxFreeEdits: integer('max_free_edits').notNull().default(3),
    completionPercent: integer('completion_percent').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => ({
    userIdx: index('dance_cards_user_idx').on(table.userId),
    statusIdx: index('dance_cards_status_idx').on(table.status),
  }),
);

export const assets = pgTable(
  'assets',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    danceCardId: uuid('dance_card_id').references(() => danceCards.id, {
      onDelete: 'set null',
    }),
    mimeType: text('mime_type').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    base64Data: text('base64_data').notNull(),
    isPublic: boolean('is_public').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => ({
    userIdx: index('assets_user_idx').on(table.userId),
  }),
);

export const domains = pgTable(
  'domains',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    danceCardId: uuid('dance_card_id')
      .notNull()
      .unique()
      .references(() => danceCards.id, { onDelete: 'cascade' }),
    subdomain: text('subdomain').notNull().unique(),
    fullUrl: text('full_url').notNull(),
    status: text('status').notNull().default('pending'),
    isLocked: boolean('is_locked').notNull().default(false),
    confirmedAt: timestamp('confirmed_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => ({
    subdomainIdx: index('domains_subdomain_idx').on(table.subdomain),
  }),
);

export const orders = pgTable(
  'orders',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    danceCardId: uuid('dance_card_id')
      .notNull()
      .references(() => danceCards.id, { onDelete: 'cascade' }),
    orderNumber: text('order_number').notNull().unique(),
    subdomainReserved: text('subdomain_reserved').notNull(),
    amountInr: integer('amount_inr').notNull(),
    paymentStatus: text('payment_status').notNull().default('pending'),
    razorpayOrderId: text('razorpay_order_id').unique(),
    razorpayPaymentId: text('razorpay_payment_id').unique(),
    razorpaySignature: text('razorpay_signature'),
    paidAt: timestamp('paid_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => ({
    userIdx: index('orders_user_idx').on(table.userId),
    cardIdx: index('orders_card_idx').on(table.danceCardId),
  }),
);

export const invoices = pgTable(
  'invoices',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    orderId: uuid('order_id')
      .notNull()
      .unique()
      .references(() => orders.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    invoiceNumber: text('invoice_number').notNull().unique(),
    emailStatus: text('email_status').notNull().default('pending'),
    issuedAt: timestamp('issued_at').defaultNow().notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => ({
    userIdx: index('invoices_user_idx').on(table.userId),
  }),
);
