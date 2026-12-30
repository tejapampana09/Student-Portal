export class PortalError extends Error {
  constructor(public kind: 'format' | 'expired') {
    super(kind);
  }
}
