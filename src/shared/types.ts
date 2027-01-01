export interface CardColorPalette {
  primary: string;
  background: string;
  presetId?: string;
}

export interface PersonalInformation {
  introduction?: string;
  tagline?: string;
  colorPalette?: CardColorPalette;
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
  interestsTags?: string[];
  signatureQuote?: string;
}

export interface ContactSphereEntry {
  category: string;
  name?: string;
}

export interface JourneyStat {
  value: string;
  label: string;
}

export interface ServiceItem {
  title: string;
  description?: string;
}

export interface PortfolioItem {
  id: string;
  title: string;
  category?: string;
  linkLabel?: string;
  url?: string;
  imageUrl?: string | null;
}

export interface ProfessionalProfile {
  professionalGoal?: string;
  accomplishments?: string;
  accomplishmentsList?: string[];
  activitiesInterests?: string;
  networks?: string;
  networksList?: string[];
  skills?: string[];
  strengths?: string[];
  topCustomers?: string[];
  journeyStats?: JourneyStat[];
  services?: ServiceItem[];
  portfolio?: PortfolioItem[];
}

export interface NetworkingInformation {
  contactSphere?: ContactSphereEntry[];
  specificReferrals?: string;
  targetConnections?: string;
  helpfulIntroductions?: string;
  referralTriggers?: string[];
  referralHookPrimary?: string;
  referralHookSecondary?: string;
  officeAddress?: string;
  contactMobile?: string;
  contactEmail?: string;
}

export type DanceCardStatus = 'draft' | 'payment_pending' | 'active' | 'expired';

export interface MemberProfile {
  id: string;
  fullName: string;
  email: string;
  mobile: string;
  avatarUrl: string | null;
  authMethod: 'google' | 'password';
  needsMobileOnboarding?: boolean;
  createdAt?: string;
}

export interface DomainInfo {
  id: string;
  subdomain: string;
  fullUrl: string;
  status: string;
  isLocked: boolean;
  confirmedAt: string | null;
}

export interface DanceCardRecord {
  id: string;
  userId: string;
  profilePhotoAssetId: string | null;
  profilePhotoUrl: string | null;
  personalInformation: PersonalInformation;
  businessInformation: BusinessInformation;
  familyInformation: FamilyInformation;
  personalInterests: PersonalInterests;
  professionalProfile: ProfessionalProfile;
  networkingInformation: NetworkingInformation;
  status: DanceCardStatus;
  editCount: number;
  maxFreeEdits: number;
  completionPercent: number;
  createdAt: string;
  updatedAt: string;
  domain?: DomainInfo | null;
  owner?: {
    fullName: string;
    email: string;
    mobile: string;
  };
}

export interface OrderRecord {
  id: string;
  danceCardId: string;
  orderNumber: string;
  subdomainReserved: string;
  amountInr: number;
  paymentStatus: string;
  razorpayOrderId: string | null;
  razorpayPaymentId: string | null;
  paidAt: string | null;
  createdAt: string;
  companyName?: string | null;
  fullUrl?: string | null;
  invoice?: {
    id: string;
    invoiceNumber: string;
    emailStatus: string;
    issuedAt: string;
  } | null;
}

export const RESERVED_SUBDOMAINS = new Set([
  'www',
  'app',
  'api',
  'admin',
  'mail',
  'smtp',
  'imap',
  'ftp',
  'cdn',
  'static',
  'assets',
  'dashboard',
  'login',
  'signup',
  'register',
  'auth',
  'checkout',
  'billing',
  'support',
  'help',
  'docs',
  'blog',
  'status',
  'root',
  'pixelkey',
  'bni',
  'test',
  'staging',
  'dev',
]);

export function sanitizeSubdomain(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

export function validateSubdomain(raw: string): { valid: boolean; cleaned: string; error?: string } {
  const cleaned = sanitizeSubdomain(raw);
  if (cleaned.length < 3) {
    return { valid: false, cleaned, error: 'Subdomain must be at least 3 characters.' };
  }
  if (cleaned.length > 48) {
    return { valid: false, cleaned, error: 'Subdomain must be 48 characters or fewer.' };
  }
  if (!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/.test(cleaned)) {
    return { valid: false, cleaned, error: 'Use only lowercase letters, numbers, and hyphens.' };
  }
  if (RESERVED_SUBDOMAINS.has(cleaned)) {
    return { valid: false, cleaned, error: `"${cleaned}" is a reserved name. Please choose another.` };
  }
  return { valid: true, cleaned };
}

export function validateIndianMobile(raw: string): boolean {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10) return /^[6-9]\d{9}$/.test(digits);
  if (digits.length === 12 && digits.startsWith('91')) return /^91[6-9]\d{9}$/.test(digits);
  return false;
}

export function normalizeIndianMobile(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return `+${digits}`;
  if (digits.length === 10) return `+91${digits}`;
  return raw.trim();
}

export function getRootDomain(): string {
  if (typeof window !== 'undefined' && import.meta.env?.VITE_ROOT_DOMAIN) {
    return String(import.meta.env.VITE_ROOT_DOMAIN);
  }
  return 'dancecard.pixelkey.com';
}

export function calculateCompletion(card: {
  profilePhotoUrl?: string | null;
  personalInformation?: PersonalInformation;
  businessInformation?: BusinessInformation;
  familyInformation?: FamilyInformation;
  personalInterests?: PersonalInterests;
  professionalProfile?: ProfessionalProfile;
  networkingInformation?: NetworkingInformation;
}): number {
  const checks: boolean[] = [
    Boolean(card.profilePhotoUrl && card.profilePhotoUrl.trim()),
    Boolean(card.personalInformation?.introduction?.trim()),
    Boolean(card.businessInformation?.companyName?.trim()),
    Boolean(card.businessInformation?.businessCategory?.trim()),
    Boolean(card.businessInformation?.yearsInBusiness?.trim()),
    Boolean(card.businessInformation?.officeLocation?.trim()),
    Boolean(card.businessInformation?.previousExperience?.trim()),
    Boolean(card.familyInformation?.spouseName?.trim() || card.familyInformation?.fatherName?.trim() || card.familyInformation?.motherName?.trim()),
    Boolean(card.personalInterests?.hobbies?.trim()),
    Boolean(card.personalInterests?.burningDesire?.trim()),
    Boolean(card.personalInterests?.keyToSuccess?.trim()),
    Boolean(card.personalInterests?.unknownFact?.trim()),
    Boolean(card.professionalProfile?.professionalGoal?.trim()),
    Boolean(card.professionalProfile?.accomplishments?.trim()),
    Boolean(card.professionalProfile?.activitiesInterests?.trim()),
    Boolean(card.professionalProfile?.networks?.trim()),
    Boolean((card.professionalProfile?.skills || []).filter((s) => s.trim()).length > 0),
    Boolean((card.professionalProfile?.strengths || []).filter((s) => s.trim()).length > 0),
    Boolean((card.professionalProfile?.topCustomers || []).filter((s) => s.trim()).length > 0),
    Boolean((card.networkingInformation?.contactSphere || []).filter((c) => c.category?.trim()).length > 0),
    Boolean(card.networkingInformation?.specificReferrals?.trim()),
    Boolean(card.networkingInformation?.targetConnections?.trim()),
    Boolean(card.networkingInformation?.officeAddress?.trim()),
  ];

  const completed = checks.filter(Boolean).length;
  return Math.round((completed / checks.length) * 100);
}

export function formatInr(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatDate(value?: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function getStatusLabel(status: string): string {
  switch (status) {
    case 'active':
      return 'Active';
    case 'payment_pending':
      return 'Payment Pending';
    case 'draft':
      return 'Draft';
    case 'expired':
      return 'Expired';
    case 'paid':
      return 'Paid';
    case 'pending':
      return 'Pending';
    case 'failed':
      return 'Failed';
    case 'refunded':
      return 'Refunded';
    default:
      return 'Not Created';
  }
}

export function getPasswordStrength(password: string): { score: number; label: string; color: string } {
  if (!password) return { score: 0, label: '', color: 'bg-slate-200' };
  let score = 0;
  if (password.length >= 8) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;
  if (score <= 1) return { score: 1, label: 'Weak', color: 'bg-red-500' };
  if (score === 2) return { score: 2, label: 'Fair', color: 'bg-amber-500' };
  if (score === 3) return { score: 3, label: 'Good', color: 'bg-sky-600' };
  return { score: 4, label: 'Strong', color: 'bg-emerald-600' };
}

export const SHOWCASE_EXECUTIVE_CARD: DanceCardRecord = {
  id: 'showcase-rohan-deshmukh',
  userId: 'showcase',
  profilePhotoAssetId: null,
  profilePhotoUrl: null,
  personalInformation: {
    introduction:
      'Founder of Deshmukh BuildTech with 12+ years helping mid-market manufacturers and hospitality brands design energy-efficient commercial spaces across Maharashtra and Gujarat.',
    tagline: 'Your go-to partner for commercial design, build & everything in between.',
  },
  businessInformation: {
    companyName: 'Deshmukh BuildTech Pvt. Ltd.',
    businessCategory: 'Commercial Architecture & Design-Build',
    yearsInBusiness: '12 Years',
    officeLocation: 'Baner, Pune · Maharashtra',
    chapterName: 'BNI Synergy Pune',
    designation: 'Managing Director',
    previousExperience: 'Led turnkey infrastructure delivery for 40+ corporate campuses and industrial parks across Western India prior to founding BuildTech.',
    website: 'https://deshmukhbuildtech.example',
  },
  familyInformation: {
    spouseName: 'Ananya Deshmukh (Interior Lighting Consultant)',
    childrenNames: 'Aarav & Meera',
    motherName: 'Sunita Deshmukh',
    fatherName: 'Prakash Deshmukh',
  },
  personalInterests: {
    hobbies: 'Long-distance cycling, architectural sketching, filter coffee roasting',
    burningDesire: 'Deliver India’s first net-zero commercial business park engineered for SME founders.',
    keyToSuccess: 'Show up prepared, listen before proposing, and treat every referral like a personal reputation deposit.',
    unknownFact: 'Completed the 600 km Pune–Goa coastal brevet on a single weekend.',
    interestsTags: ['Cycling', 'Sketching', 'Travel', 'Mentoring', 'Coffee Roasting'],
    signatureQuote:
      'I represented Western India in architectural sustainability summits—bringing the same discipline, speed, and precision to every commercial build.',
  },
  professionalProfile: {
    professionalGoal: 'Build 25 high-trust developer and industrial consultant partnerships across Mumbai, Pune, and Bengaluru this year.',
    accomplishments: 'Delivered 1.8M sq. ft. of commercial workspaces with 96% on-time handover across 68 enterprise clients.',
    accomplishmentsList: [
      'Delivered 1.8M sq. ft. of commercial workspaces with 96% on-time handover',
      'Recognized for LEED-certified corporate retrofits across 3 states',
      'Built a single-point design-build team serving 68 enterprise clients',
    ],
    activitiesInterests: 'CREDAI Member · Green Building Council Associate · Youth Entrepreneurship Mentor',
    networks: 'BNI Synergy Pune · MCCIA Pune · Indian Institute of Architects',
    networksList: [
      'BNI Synergy Pune — Active Member',
      'MCCIA Pune Business Forum',
      'Indian Institute of Architects',
      'CREDAI Commercial Chapter',
      'Green Building Council Associate',
    ],
    skills: ['Turnkey Design-Build', 'LEED Commercial Retrofits', 'Cost Engineering', 'Regulatory Approvals', 'Corporate Interiors'],
    strengths: ['On-Time Delivery Guarantee', 'Single-Point Accountability', 'Transparent BOQ Pricing', 'Industrial Zoning Expertise'],
    topCustomers: ['Sahyadri Precision Tools', 'Verve Hospitality Group', 'Deccan Cold Logistics', 'Kalyani MedTech Park'],
    journeyStats: [
      { value: '12', label: 'Years in business' },
      { value: '40+', label: 'Campuses delivered' },
      { value: '5+', label: 'Years in BNI Synergy' },
      { value: '68+', label: 'Enterprise clients' },
    ],
    services: [
      { title: 'Turnkey Design-Build', description: 'End-to-end architecture, engineering, and site execution.' },
      { title: 'Commercial Interiors', description: 'High-impact corporate offices and hospitality workspaces.' },
      { title: 'LEED Retrofits', description: 'Energy-efficient upgrades for modern industrial facilities.' },
      { title: 'Cost Engineering', description: 'Transparent BOQ planning and value optimization.' },
      { title: 'Regulatory Approvals', description: 'Fast-track zoning, fire, and municipal clearances.' },
      { title: 'Workspace Strategy', description: 'Future-ready floor plans engineered for growing teams.' },
    ],
    portfolio: [
      {
        id: 'proj-1',
        title: 'Sahyadri Tech Campus',
        category: 'Commercial Architecture',
        linkLabel: 'View project',
        url: 'https://deshmukhbuildtech.example',
        imageUrl: null,
      },
      {
        id: 'proj-2',
        title: 'Verve Hospitality Lounge',
        category: 'Interior Design & Build',
        linkLabel: 'View case study',
        url: 'https://deshmukhbuildtech.example',
        imageUrl: null,
      },
    ],
  },
  networkingInformation: {
    contactSphere: [
      { category: 'Commercial Real Estate Broker', name: 'Open Seat' },
      { category: 'MEP & HVAC Contractor', name: 'Power Team' },
      { category: 'Corporate Loan Advisor', name: 'Power Team' },
      { category: 'Chartered Accountant (Industrial)', name: 'Trusted Partner' },
      { category: 'Office Furniture Manufacturer', name: 'Power Team' },
      { category: 'Solar EPC Partner', name: 'Trusted Partner' },
    ],
    specificReferrals: 'Manufacturing founders expanding factory offices above 15,000 sq. ft. or multi-city clinics standardizing interior fit-outs.',
    targetConnections: 'CFOs, Admin Heads, and Commercial Developers planning Q1–Q3 workspace expansion in Pune, Mumbai, or Nashik.',
    helpfulIntroductions: 'Industrial land aggregators, MIDC consultants, and private equity operating partners overseeing portfolio facilities.',
    referralTriggers: [
      'New business owners building a commercial office or facility from scratch',
      'Expanding manufacturers needing turnkey workspace above 15,000 sq. ft.',
      'Established brands ready for an energy-efficient interior redesign',
    ],
    referralHookPrimary: 'I am expanding my office.',
    referralHookSecondary: 'We need a design-build partner.',
    officeAddress: 'Suite 402, Crest Business Hub, Baner Road, Pune 411045',
    contactMobile: '+91 98220 44120',
    contactEmail: 'rohan@deshmukhbuildtech.in',
  },
  status: 'active',
  editCount: 0,
  maxFreeEdits: 3,
  completionPercent: 100,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  domain: {
    id: 'showcase-domain',
    subdomain: 'rohan-deshmukh',
    fullUrl: 'rohan-deshmukh.dancecard.pixelkey.com',
    status: 'active',
    isLocked: true,
    confirmedAt: new Date().toISOString(),
  },
  owner: {
    fullName: 'Rohan Deshmukh',
    email: 'rohan@deshmukhbuildtech.in',
    mobile: '+91 98220 44120',
  },
};
