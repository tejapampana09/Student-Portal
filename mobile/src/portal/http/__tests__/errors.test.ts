import { readNetworkFailure } from '../errors';

describe('network failures', () => {
  it('tells a missing certificate from missing internet', () => {
    expect(readNetworkFailure(new Error('fetch failed: java.security.cert.CertPathValidatorException: Trust anchor for certification path not found.')).kind).toBe('certificate');
    expect(readNetworkFailure(new Error('fetch failed: Unable to resolve host "student.srmap.edu.in": No address associated with hostname')).kind).toBe('offline');
    expect(readNetworkFailure(new Error('fetch failed: The Internet connection appears to be offline.')).kind).toBe('offline');
    expect(readNetworkFailure(new Error('fetch failed: SSL handshake timed out')).kind).toBe('timeout');
  });

  it('shows the reason when it is something else', () => {
    const failure = readNetworkFailure(new Error('fetch failed: unexpected end of stream'));
    expect(failure).toMatchObject({ kind: 'connection', message: 'Could not connect to the college site: unexpected end of stream' });
  });
});