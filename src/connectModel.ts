export const CONNECT_PROTOCOL_VERSION = 1;
export const DEFAULT_CONNECT_PORT = 53318;
export const MAX_TRANSFER_BYTES = 250 * 1024 * 1024;

export type PairQrPayload = {
  app: 'camscan-connect';
  v: number;
  ip: string;
  port: number;
  name: string;
  pin: string;
};

export type PairedPc = {
  ip: string;
  port: number;
  pcName: string;
  token: string;
  pairedAt: number;
};

export type OutboxItem = {
  id: string;
  name: string;
  size: number;
  mime: string;
  sha256: string;
  createdAt: number;
};

export type PickedFile = {
  uri: string;
  name: string;
  size: number;
  mime?: string;
};

export type SentHistoryItem = {
  id: string;
  name: string;
  size: number;
  sha256: string;
  sentAt: number;
};

export function isPrivateLanIpv4(ip: string): boolean {
  const trimmed = ip.trim();
  const parts = trimmed.split('.');
  if (parts.length !== 4) return false;
  const nums = parts.map(p => (/^\d{1,3}$/.test(p) ? Number(p) : -1));
  if (nums.some(n => n < 0 || n > 255)) return false;
  const [a, b] = nums;
  if (a === 10) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 127) return true;
  return false;
}

export function validPort(port: number): boolean {
  return Number.isInteger(port) && port >= 1024 && port <= 65535;
}

export function validPin(pin: string): boolean {
  return /^\d{6}$/.test(pin.trim());
}

export function parsePairQr(raw: string): PairQrPayload | null {
  try {
    const data = JSON.parse(raw.trim());
    if (!data || typeof data !== 'object') return null;
    if (data.app !== 'camscan-connect') return null;
    if (data.v !== CONNECT_PROTOCOL_VERSION) return null;
    if (typeof data.ip !== 'string' || !isPrivateLanIpv4(data.ip)) return null;
    const port = typeof data.port === 'number' ? data.port : Number(data.port);
    if (!validPort(port)) return null;
    if (typeof data.pin !== 'string' || !validPin(data.pin)) return null;
    const name = typeof data.name === 'string' && data.name.trim() ? data.name.trim().slice(0, 64) : 'PC Windows';
    return {
      app: 'camscan-connect',
      v: CONNECT_PROTOCOL_VERSION,
      ip: data.ip.trim(),
      port,
      name,
      pin: data.pin.trim(),
    };
  } catch {
    return null;
  }
}

export function sanitizeReceivedFilename(name: string): string {
  const base = name.replace(/\\/g, '/').split('/').pop() ?? '';
  const cleaned = base
    .normalize('NFC')
    .replace(/[\u0000-\u001f<>:"|?*]/g, '_')
    .replace(/^\.+/, '')
    .trim()
    .slice(0, 120);
  return cleaned || 'tai-lieu-pc.bin';
}

export function pickDisplayName(name: string | null | undefined, uri: string, index: number, fallbackExt = 'bin'): string {
  const trimmed = (name ?? '').trim();
  if (trimmed) return sanitizeReceivedFilename(trimmed);
  let tail = '';
  try {
    tail = decodeURIComponent(uri.split('?')[0].replace(/\\/g, '/').split('/').pop() ?? '').trim();
  } catch {
    tail = (uri.split('?')[0].replace(/\\/g, '/').split('/').pop() ?? '').trim();
  }
  if (tail && tail.includes('.')) return sanitizeReceivedFilename(tail);
  const ext = fallbackExt.replace(/^\.+/, '') || 'bin';
  return sanitizeReceivedFilename(`tep-gui-${index + 1}.${ext}`);
}

export function mimeForFilename(name: string): string {
  const lower = name.toLowerCase();
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.heic')) return 'image/heic';
  if (lower.endsWith('.docx')) return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  if (lower.endsWith('.doc')) return 'application/msword';
  if (lower.endsWith('.xlsx')) return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  if (lower.endsWith('.xls')) return 'application/vnd.ms-excel';
  if (lower.endsWith('.pptx')) return 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
  if (lower.endsWith('.ppt')) return 'application/vnd.ms-powerpoint';
  if (lower.endsWith('.txt')) return 'text/plain';
  if (lower.endsWith('.csv')) return 'text/csv';
  if (lower.endsWith('.zip')) return 'application/zip';
  return 'application/octet-stream';
}

export function isImageFile(name: string, mime?: string): boolean {
  const lower = name.toLowerCase();
  return /\.(jpe?g|png|webp)$/.test(lower) || (mime ?? '').startsWith('image/');
}

export function isPdfFile(name: string, mime?: string): boolean {
  return name.toLowerCase().endsWith('.pdf') || mime === 'application/pdf';
}

export function formatLanError(raw: unknown): string {
  const text = (raw instanceof Error ? raw.message : String(raw ?? '')).trim();
  if (!text) return 'Không kết nối được tới máy tính.';
  const caused = text.split(/→\s*Caused by:\s*/i);
  const tail = (caused[caused.length - 1] ?? text)
    .replace(/^[a-zA-Z0-9_.]*(?:Exception|Error):\s*/i, '')
    .trim();
  const check = (tail || text).toLowerCase();
  if (check.includes('sockettimeoutexception') || check.includes('failed to connect') || check.includes('timed out')) {
    return 'Không kết nối được tới PC (quá thời gian chờ). Kiểm tra trên Tool PC đã bật "Kết nối điện thoại", đúng IP LAN và đã bấm "Mở tường lửa" chưa.';
  }
  if (check.includes('econnrefused') || check.includes('connection refused')) {
    return 'PC từ chối kết nối. Hãy mở Tool PC và bấm "Bật kết nối điện thoại".';
  }
  if (check.includes('noroutetohost') || check.includes('ehostunreach') || check.includes('enetunreach')) {
    return 'Không tìm thấy PC trong mạng hiện tại. Kiểm tra điện thoại và máy tính có dùng chung Wi-Fi/Hotspot không.';
  }
  return tail || text;
}
