import type { Status } from './tuning.ts';

export const STATUS_COLORS: Record<Status, string> = {
  green: '#2e9e4f',
  yellow: '#f08c00', // orange: the middle range, 3 to 10 cents off
  red: '#d9382c',
  gray: '#9aa0a6',
};
