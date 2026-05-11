export type MembershipTier = 'FREE' | 'VIP' | 'PERMANENT_VIP';

export const MEMBERSHIP_TIER_LABEL_MAP: Record<MembershipTier, string> = {
  FREE: '尊贵会员',
  VIP: 'VIP',
  PERMANENT_VIP: '永久VIP',
};

export function getMembershipTierLabel(tier: MembershipTier): string {
  return MEMBERSHIP_TIER_LABEL_MAP[tier];
}
