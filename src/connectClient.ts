import {Platform} from 'react-native';
import * as FS from 'expo-file-system/legacy';
import ScanImage from '../modules/scan-image';
import {id} from './model';
import {getSetting,setSetting} from './storage';
import {
  CONNECT_PROTOCOL_VERSION,
  formatLanError,
  isPrivateLanIpv4,
  mimeForFilename,
  pickDisplayName,
  sanitizeReceivedFilename,
  validPin,
  validPort,
  type OutboxItem,
  type PairedPc,
  type PickedFile,
  type SentHistoryItem,
} from './connectModel';

const PAIRED_KEY = 'connect_paired_pc';
const DEVICE_ID_KEY = 'connect_device_id';
const inboxDir = () => (FS.documentDirectory ?? '') + 'scanviet/inbox/';

function ensureAndroid() {
  if (Platform.OS !== 'android') {
    throw Error('Kết nối PC LAN hiện hỗ trợ trên Android.');
  }
}

async function runLan<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    throw Error(formatLanError(e));
  }
}

export function getDeviceId(): string {
  const existing = getSetting(DEVICE_ID_KEY, '');
  if (existing) return existing;
  const fresh = 'android-' + id();
  setSetting(DEVICE_ID_KEY, fresh);
  return fresh;
}

export function getPairedPc(): PairedPc | null {
  const raw = getSetting(PAIRED_KEY, '');
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as PairedPc;
    if (
      parsed &&
      typeof parsed.ip === 'string' &&
      isPrivateLanIpv4(parsed.ip) &&
      validPort(parsed.port) &&
      typeof parsed.token === 'string' &&
      parsed.token.length >= 16
    ) {
      return parsed;
    }
  } catch {
    // ignore corrupt stored setting
  }
  return null;
}

export function savePairedPc(pc: PairedPc | null) {
  setSetting(PAIRED_KEY, pc ? JSON.stringify(pc) : '');
}

function parseJsonSafe<T>(raw: string): T | null {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export async function pairWithPc(ip: string, port: number, pin: string, deviceName = 'Điện thoại Android'): Promise<PairedPc> {
  ensureAndroid();
  const cleanIp = ip.trim();
  const cleanPin = pin.trim();
  if (!isPrivateLanIpv4(cleanIp)) throw Error('Chỉ cho phép địa chỉ IP mạng LAN nội bộ (192.168.x.x, 10.x.x.x...).');
  if (!validPort(port)) throw Error('Cổng kết nối phải nằm trong 1024–65535.');
  if (!validPin(cleanPin)) throw Error('Mã ghép nối PIN phải gồm đúng 6 chữ số.');

  const body = JSON.stringify({
    deviceId: getDeviceId(),
    deviceName: deviceName.trim() || 'CAMSCAN Android',
    pin: cleanPin,
  });
  const res = await runLan(() => ScanImage.lanRequest(cleanIp, port, 'POST', '/api/v1/pair', '', body));
  const parsed = parseJsonSafe<{token?: string; pcName?: string; v?: number; error?: string}>(res.body);
  if (res.status !== 200 || !parsed?.token) {
    throw Error(parsed?.error || `Không ghép nối được với máy tính (HTTP ${res.status}).`);
  }
  if (parsed.v && parsed.v !== CONNECT_PROTOCOL_VERSION) {
    throw Error(`Phiên bản giao thức không khớp (PC dùng v${parsed.v}).`);
  }
  const pc: PairedPc = {
    ip: cleanIp,
    port,
    pcName: parsed.pcName || 'PC Windows',
    token: parsed.token,
    pairedAt: Date.now(),
  };
  savePairedPc(pc);
  return pc;
}

export async function pingPc(pc: PairedPc): Promise<{pcName: string; v: number}> {
  ensureAndroid();
  const res = await runLan(() => ScanImage.lanRequest(pc.ip, pc.port, 'GET', '/api/v1/status', pc.token, ''));
  const parsed = parseJsonSafe<{pcName?: string; v?: number; ready?: boolean; error?: string}>(res.body);
  if (res.status !== 200 || !parsed?.ready) {
    throw Error(parsed?.error || `Máy tính chưa sẵn sàng (HTTP ${res.status}).`);
  }
  return {pcName: parsed.pcName || pc.pcName, v: parsed.v ?? 1};
}

export async function pickDeviceFiles(): Promise<PickedFile[]> {
  ensureAndroid();
  const picked = await ScanImage.pickFiles();
  return picked.map((item, i) => ({
    uri: item.uri,
    name: pickDisplayName(item.name, item.uri, i),
    size: item.size ?? 0,
    mime: item.mime || undefined,
  }));
}

export async function uploadFileToPc(
  pc: PairedPc,
  fileUri: string,
  fileName: string,
  explicitMime?: string
): Promise<{savedName: string; size: number; sha256: string}> {
  ensureAndroid();
  const safeName = sanitizeReceivedFilename(fileName);
  const inferred = mimeForFilename(safeName);
  const mime = inferred !== 'application/octet-stream' ? inferred : (explicitMime?.trim() || inferred);
  const res = await runLan(() => ScanImage.lanUpload(pc.ip, pc.port, pc.token, fileUri, safeName, mime));
  const parsed = parseJsonSafe<{savedName?: string; size?: number; sha256?: string; error?: string}>(res.body);
  if (res.status === 401) {
    throw Error('Phiên ghép nối đã bị thu hồi hoặc hết hạn. Hãy quét lại mã QR trên Tool PC.');
  }
  if (res.status !== 200 || !parsed?.savedName) {
    throw Error(parsed?.error || `Gửi tệp thất bại (HTTP ${res.status}).`);
  }
  return {
    savedName: parsed.savedName,
    size: parsed.size ?? res.size,
    sha256: parsed.sha256 ?? res.sha256,
  };
}

export async function uploadBatchToPc(
  pc: PairedPc,
  files: PickedFile[],
  onProgress?: (index: number, total: number, name: string) => void
): Promise<{sent: SentHistoryItem[]; failed: {name: string; error: string}[]}> {
  const sent: SentHistoryItem[] = [];
  const failed: {name: string; error: string}[] = [];
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    const name = pickDisplayName(f.name, f.uri, i);
    onProgress?.(i + 1, files.length, name);
    try {
      const res = await uploadFileToPc(pc, f.uri, name, f.mime);
      sent.push({
        id: id(),
        name: res.savedName,
        size: res.size,
        sha256: res.sha256,
        sentAt: Date.now(),
      });
    } catch (e) {
      failed.push({name, error: formatLanError(e)});
    }
  }
  return {sent, failed};
}

export async function fetchPcOutbox(pc: PairedPc): Promise<OutboxItem[]> {
  ensureAndroid();
  const res = await runLan(() => ScanImage.lanRequest(pc.ip, pc.port, 'GET', '/api/v1/outbox', pc.token, ''));
  const parsed = parseJsonSafe<{items?: OutboxItem[]; error?: string}>(res.body);
  if (res.status === 401) {
    throw Error('Phiên ghép nối đã bị thu hồi hoặc hết hạn. Hãy quét lại mã QR trên Tool PC.');
  }
  if (res.status !== 200 || !Array.isArray(parsed?.items)) {
    throw Error(parsed?.error || `Không tải được danh sách tệp từ PC (HTTP ${res.status}).`);
  }
  return parsed.items;
}

export async function downloadOutboxItem(pc: PairedPc, item: OutboxItem): Promise<{uri: string; name: string; size: number; sha256: string}> {
  ensureAndroid();
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(item.id)) {
    throw Error('Mã tệp từ PC không hợp lệ.');
  }
  const dir = inboxDir();
  await FS.makeDirectoryAsync(dir, {intermediates: true});
  const safeName = sanitizeReceivedFilename(item.name);
  const target = dir + id() + '-' + safeName;
  const result = await runLan(() =>
    ScanImage.lanDownload(
      pc.ip,
      pc.port,
      pc.token,
      '/api/v1/download/' + item.id,
      target,
      item.sha256 ?? ''
    )
  );
  // Best-effort ack back to PC so transfer history updates
  await ScanImage.lanRequest(pc.ip, pc.port, 'POST', '/api/v1/outbox/' + item.id + '/ack', pc.token, '{}').catch(() => {});
  return {uri: target, name: safeName, size: result.size, sha256: result.sha256};
}
