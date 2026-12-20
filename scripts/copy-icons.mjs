import { copyFile, mkdir } from 'node:fs/promises';

const names = [
  'arrow-down', 'arrow-left', 'arrow-right', 'arrow-up', 'arrow-up-right', 'binary', 'braces',
  'calculator', 'chart-no-axes-column', 'check', 'chevron-down', 'chevron-right', 'clock-3', 'code-xml', 'command',
  'copy', 'database', 'download', 'external-link', 'file-check', 'file-spreadsheet', 'file-text', 'fingerprint',
  'git-compare-arrows', 'github', 'globe', 'hash', 'key-round', 'layout-grid', 'link', 'menu',
  'moon', 'network', 'palette', 'panel-left-close', 'panel-left-open', 'play', 'qr-code', 'regex', 'scan-search', 'search',
  'send', 'settings', 'shield-check', 'sparkles', 'star', 'sun', 'terminal', 'trash-2',
  'upload', 'workflow', 'x',
];
await mkdir('public/icons', { recursive: true });
await Promise.all(names.map(name => copyFile(
  'node_modules/lucide-static/icons/' + name + '.svg',
  'public/icons/' + name + '.svg',
)));
