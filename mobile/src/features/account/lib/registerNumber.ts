export function formatRegisterNumber(value: string): string {
  return value.replace(/\s+/g, '').toUpperCase();
}