import type { WebsiteInquiry } from '../types/erp';

export const DEFAULT_SITE_ASSETS = {
  hero: '/src/assets/images/marketing_group_hero_1795364748777.jpg',
  realEstate: '/src/assets/images/division_real_estate_1795364750314.jpg',
  bagFactory: '/src/assets/images/division_bag_factory_1795364750474.jpg',
  carpenter: '/src/assets/images/division_carpenter_cnc_1795364751544.jpg',
} as const;

export const ALLOWED_INQUIRY_DIVISIONS: WebsiteInquiry['division'][] = [
  'Real Estate',
  'Property Marketing',
  'Bag Factory',
  'Carpenter CNC',
  'General Group',
];

/**
 * Validates public asset URLs before storing in CMS or rendering in HTML.
 * Rejects javascript:, vbscript:, HTML/SVG data URLs, and arbitrary untrusted schemes.
 */
export function sanitizePublicAssetUrl(rawUrl: unknown, fallback: string): string {
  if (typeof rawUrl !== 'string') return fallback;
  const trimmed = rawUrl.trim();
  if (!trimmed) return fallback;

  if (trimmed.startsWith('/src/') || trimmed === '/icon.svg' || trimmed.startsWith('/assets/')) {
    if (trimmed.includes('..') || /[\s<>"'`]/.test(trimmed)) return fallback;
    return trimmed;
  }

  if (/^https:\/\/[^\s<>"'`]+$/i.test(trimmed)) {
    return trimmed;
  }

  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    if (trimmed.length <= 900_000) return trimmed;
    return fallback;
  }

  return fallback;
}

export interface InquiryValidationResult {
  valid: boolean;
  error?: string;
  sanitized?: {
    name: string;
    phone: string;
    email: string;
    division: WebsiteInquiry['division'];
    subject: string;
    message: string;
  };
}

export function validateInquiryPayload(input: Record<string, unknown>): InquiryValidationResult {
  const name = typeof input.name === 'string' ? input.name.trim().slice(0, 80) : '';
  const phone = typeof input.phone === 'string' ? input.phone.trim().slice(0, 32) : '';
  const email = typeof input.email === 'string' ? input.email.trim().slice(0, 100) : '';
  const subject = typeof input.subject === 'string' ? input.subject.trim().slice(0, 120) : '';
  const message = typeof input.message === 'string' ? input.message.trim().slice(0, 1000) : '';
  const divisionRaw = typeof input.division === 'string' ? input.division.trim() : 'General Group';

  if (name.length < 2) {
    return { valid: false, error: 'Please enter your full name (at least 2 characters).' };
  }

  const digits = phone.replace(/\D/g, '');
  if (digits.length < 7) {
    return { valid: false, error: 'Please enter a valid contact phone or WhatsApp number.' };
  }

  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { valid: false, error: 'Please enter a valid email address.' };
  }

  if (message.length < 5) {
    return { valid: false, error: 'Please include brief details about your requirement.' };
  }

  const division = ALLOWED_INQUIRY_DIVISIONS.includes(divisionRaw as WebsiteInquiry['division'])
    ? (divisionRaw as WebsiteInquiry['division'])
    : 'General Group';

  return {
    valid: true,
    sanitized: {
      name,
      phone,
      email,
      division,
      subject: subject || `${division} Quote Request`,
      message,
    },
  };
}
