// Canonical 10 Worlds Sequence & User-Facing Terminology Helper (P0)

export const WORLD_ORDER = [
  'Life',
  'Compete',
  'Fun',
  'Work',
  'Adventure',
  'Train',
  'Breed',
  'Art',
  'Heal',
  'Purpose'
];

export const sortWorlds = (worlds) => {
  if (!Array.isArray(worlds)) return [];
  return [...worlds].sort((a, b) => {
    const aName = typeof a === 'string' ? a : (a?.name || a?.world_name || '');
    const bName = typeof b === 'string' ? b : (b?.name || b?.world_name || '');
    const aIdx = WORLD_ORDER.indexOf(aName);
    const bIdx = WORLD_ORDER.indexOf(bName);
    return (aIdx === -1 ? 999 : aIdx) - (bIdx === -1 ? 999 : bIdx);
  });
};

export const STATUS_LABELS = {
  generalStatus: 'Live Social Status',
  liveVerified: 'Complete Verification',
  needsReview: 'Needs Review',
  broken: 'Broken',
  unverified: 'Unverified Sheet Data'
};

export function getStatusLabel(key) {
  return STATUS_LABELS[key] || key;
}
