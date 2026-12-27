import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatLanError,
  isImageFile,
  isPdfFile,
  isPrivateLanIpv4,
  mimeForFilename,
  parsePairQr,
  pickDisplayName,
  sanitizeReceivedFilename,
  validPin,
  validPort,
} from '../src/connectModel.ts';

test('private LAN IPv4 check accepts RFC1918 and loopback, rejects public IPs', () => {
  assert.equal(isPrivateLanIpv4('192.168.1.25'), true);
  assert.equal(isPrivateLanIpv4('10.0.0.5'), true);
  assert.equal(isPrivateLanIpv4('172.16.0.1'), true);
  assert.equal(isPrivateLanIpv4('172.31.255.254'), true);
  assert.equal(isPrivateLanIpv4('127.0.0.1'), true);
  assert.equal(isPrivateLanIpv4('172.32.0.1'), false);
  assert.equal(isPrivateLanIpv4('8.8.8.8'), false);
  assert.equal(isPrivateLanIpv4('192.168.1.999'), false);
  assert.equal(isPrivateLanIpv4('example.com'), false);
});

test('parsePairQr validates app, version, private IP, port, and 6-digit PIN', () => {
  const valid = parsePairQr(JSON.stringify({
    app: 'camscan-connect',
    v: 1,
    ip: '192.168.1.42',
    port: 53318,
    name: 'MAY-VAN-PHONG',
    pin: '123456',
  }));
  assert.deepEqual(valid, {
    app: 'camscan-connect',
    v: 1,
    ip: '192.168.1.42',
    port: 53318,
    name: 'MAY-VAN-PHONG',
    pin: '123456',
  });

  // Reject public IP, wrong version, bad PIN, bad port
  assert.equal(parsePairQr(JSON.stringify({ app: 'camscan-connect', v: 1, ip: '1.1.1.1', port: 53318, pin: '123456' })), null);
  assert.equal(parsePairQr(JSON.stringify({ app: 'camscan-connect', v: 2, ip: '192.168.1.2', port: 53318, pin: '123456' })), null);
  assert.equal(parsePairQr(JSON.stringify({ app: 'camscan-connect', v: 1, ip: '192.168.1.2', port: 53318, pin: '1234' })), null);
  assert.equal(parsePairQr(JSON.stringify({ app: 'camscan-connect', v: 1, ip: '192.168.1.2', port: 80, pin: '123456' })), null);
  assert.equal(parsePairQr('not json'), null);
  assert.equal(validPin('009988'), true);
  assert.equal(validPort(53318), true);
});

test('sanitizeReceivedFilename prevents path traversal and preserves Vietnamese names', () => {
  assert.equal(sanitizeReceivedFilename('../../Windows/System32/evil.pdf'), 'evil.pdf');
  assert.equal(sanitizeReceivedFilename('..\\..\\secret\\Hợp đồng 2026.pdf'), 'Hợp đồng 2026.pdf');
  assert.equal(sanitizeReceivedFilename('...'), 'tai-lieu-pc.bin');
  assert.equal(isPdfFile('Hợp đồng.PDF'), true);
  assert.equal(isImageFile('anh-scan.jpg'), true);
});

test('pickDisplayName resolves display name, URI tail, or safe fallback and maps office/archive MIME types', () => {
  assert.equal(pickDisplayName('Báo giá tháng 12.xlsx', 'content://com.android.providers/doc/42', 0), 'Báo giá tháng 12.xlsx');
  assert.equal(pickDisplayName('', 'file:///storage/emulated/0/Download/Hop%20dong.pdf', 0), 'Hop dong.pdf');
  assert.equal(pickDisplayName(null, 'content://media/external/images/media/12345', 2, 'jpg'), 'tep-gui-3.jpg');
  assert.equal(mimeForFilename('baocao.xlsx'), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  assert.equal(mimeForFilename('slide.pptx'), 'application/vnd.openxmlformats-officedocument.presentationml.presentation');
  assert.equal(mimeForFilename('tailieu.zip'), 'application/zip');
  assert.equal(mimeForFilename('anh.webp'), 'image/webp');
});

test('formatLanError strips Expo native rejection wrapper and formats timeout/refused errors', () => {
  const nativeTimeout =
    "Call to function 'ScanImage.lanUpload' has been rejected.\n→ Caused by: java.net.SocketTimeoutException: failed to connect to /192.168.1.10 (port 53318) after 8000ms";
  assert.match(formatLanError(new Error(nativeTimeout)), /quá thời gian chờ/i);

  const nativeVietnamese =
    "Call to function 'ScanImage.lanUpload' has been rejected.\n→ Caused by: java.lang.IllegalStateException: PC 192.168.1.10:53318 chưa mở kết nối.";
  assert.equal(formatLanError(new Error(nativeVietnamese)), 'PC 192.168.1.10:53318 chưa mở kết nối.');

  assert.match(formatLanError(new Error('java.net.ConnectException: ECONNREFUSED')), /từ chối kết nối/i);
});
