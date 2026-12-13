export const LEARNED_REPLAY_ROUTE = 'api/learned-replay';

export function isLocalReplayAddress(address: string): boolean {
    const host = address.toLowerCase().replace(/^\[|\]$/g, '').replace(/^::ffff:/, '');
    if (host === 'localhost' || host === '::1') return true;
    if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return false;
    const octets = host.split('.').map(Number);
    if (octets.some(value => value > 255)) return false;
    const [a, b] = octets;
    return a === 127 || a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31);
}
