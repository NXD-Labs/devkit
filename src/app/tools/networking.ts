import { json, result, ToolDefinition, ToolError } from './contracts';
import { parseWebUrl } from './encoding';

function toAddress(value: number) {
  return [24, 16, 8, 0].map(shift => (value >>> shift) & 255).join('.');
}

export function calculateIpv4(raw: string) {
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\/(\d{1,2})$/.exec(raw.trim());
  const octets = match?.slice(1, 5).map(Number);
  const prefix = Number(match?.[5]);
  if (!octets || octets.some(octet => octet > 255) || prefix > 32) {
    throw new ToolError(['Introduce una IPv4 con prefijo entre /0 y /32, por ejemplo 192.168.1.42/24.',
      'Enter an IPv4 address with a /0 to /32 prefix, for example 192.168.1.42/24.']);
  }
  const address = octets.reduce((value, octet) => value * 256 + octet, 0);
  const size = 2 ** (32 - prefix);
  const network = Math.floor(address / size) * size;
  const end = network + size - 1;
  return {
    cidr: toAddress(network) + '/' + prefix, mask: toAddress(2 ** 32 - size),
    network: toAddress(network), broadcast: prefix < 31 ? toAddress(end) : null,
    firstHost: toAddress(network + (prefix < 31 ? 1 : 0)),
    lastHost: toAddress(end - (prefix < 31 ? 1 : 0)), usableHosts: size - (prefix < 31 ? 2 : 0),
  };
}

export function inspectUrl(raw: string) {
  const url = parseWebUrl(raw);
  return {
    protocol: url.protocol, origin: url.origin, hostname: url.hostname, port: url.port || null,
    path: url.pathname, query: Array.from(url.searchParams, ([name, value]) => ({ name, value })),
    fragment: url.hash.slice(1), hasCredentials: Boolean(url.username || url.password),
  };
}

export const networkTools: Record<string, ToolDefinition> = {
  ipv4: {
    example: '192.168.1.42/24', filename: 'subnet.json', action: ['Calcular subred', 'Calculate subnet'],
    note: ['Para /31 se muestran los dos extremos de un enlace punto a punto. /32 representa una dirección.',
      'For /31, both ends of a point-to-point link are shown. /32 represents one address.'],
    run: ({ input }) => result(json(calculateIpv4(input))),
  },
  'url-inspector': {
    example: 'https://example.com:8443/search?q=DevKit&tag=web&tag=tools#results', filename: 'url.json',
    inputLabel: ['Enlace', 'Link'], action: ['Inspeccionar URL', 'Inspect URL'],
    note: ['Analiza enlaces HTTP(S) sin conectarse a ellos. Los parámetros conservan su orden y repeticiones. El puerto predeterminado se muestra como null.',
      'Inspect HTTP(S) links without connecting to them. Parameters keep their order and duplicates. The default port is shown as null.'],
    run: ({ input }) => result(json(inspectUrl(input))),
  },
};
