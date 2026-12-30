let dark = false;

export function isDarkMode(): boolean {
  return dark;
}

export function setDarkMode(next: boolean): void {
  dark = next;
}
