export const STATUSES: Record<string, { label: string; background: string; color: string }> = {
  P: { label: 'Present', background: '#DCFCE7', color: '#15803D' },
  A: { label: 'Absent', background: '#FEE2E2', color: '#B91C1C' },
  OD: { label: 'On duty', background: '#CFFAFE', color: '#0E7490' },
  ML: { label: 'Medical leave', background: '#EDE9FE', color: '#6D28D9' },
  CL: { label: 'Casual leave', background: '#DBEAFE', color: '#1D4ED8' },
  DA: { label: 'Disciplinary action', background: '#FFEDD5', color: '#C2410C' },
  LA: { label: 'Late', background: '#FEF3C7', color: '#B45309' }
};
export const OTHER = { label: '', background: '#F1F5F9', color: '#334155' };