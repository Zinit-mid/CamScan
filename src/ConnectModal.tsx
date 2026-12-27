import React, {useEffect, useRef, useState} from 'react';
import {Alert, Modal, Platform, ScrollView, StyleSheet, Text, TextInput, View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {CameraView, useCameraPermissions} from 'expo-camera';
import * as Picker from 'expo-image-picker';
import {ActivityIndicator, Button, IconButton} from 'react-native-paper';
import type {Doc} from './model';
import {
  DEFAULT_CONNECT_PORT,
  isImageFile,
  isPdfFile,
  parsePairQr,
  pickDisplayName,
  type OutboxItem,
  type PairedPc,
  type PickedFile,
  type SentHistoryItem,
} from './connectModel';
import {
  downloadOutboxItem,
  fetchPcOutbox,
  pairWithPc,
  pickDeviceFiles,
  pingPc,
  savePairedPc,
  uploadBatchToPc,
} from './connectClient';

type Colors = {
  bg: string;
  panel: string;
  ink: string;
  muted: string;
  line: string;
  primary: string;
  on: string;
  soft: string;
};

type Props = {
  visible: boolean;
  colors: Colors;
  pairedPc: PairedPc | null;
  docs: Doc[];
  recentSent: SentHistoryItem[];
  onPairedChange: (pc: PairedPc | null) => void;
  onSentItems: (items: SentHistoryItem[]) => void;
  onSendDoc: (doc: Doc, onProgress: (msg: string) => void) => Promise<SentHistoryItem>;
  onReceiveImage: (uri: string, name: string) => Promise<void>;
  onReceivePdf: (uri: string, name: string) => Promise<void>;
  onReceiveOther: (uri: string, name: string) => Promise<void>;
  onClose: () => void;
};

const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));
const formatBytes = (n: number) =>
  n >= 1024 * 1024 ? (n / 1024 / 1024).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';

export default function ConnectModal({
  visible,
  colors: c,
  pairedPc,
  docs,
  recentSent,
  onPairedChange,
  onSentItems,
  onSendDoc,
  onReceiveImage,
  onReceivePdf,
  onReceiveOther,
  onClose,
}: Props) {
  const [ip, setIp] = useState(pairedPc?.ip ?? '');
  const [port, setPort] = useState(String(pairedPc?.port ?? DEFAULT_CONNECT_PORT));
  const [pin, setPin] = useState('');
  const [scanningQr, setScanningQr] = useState(false);
  const [showAllDocs, setShowAllDocs] = useState(false);
  const [busy, setBusy] = useState('');
  const [status, setStatus] = useState('');
  const [outbox, setOutbox] = useState<OutboxItem[]>([]);
  const [permission, requestPermission] = useCameraPermissions();
  const qrLock = useRef(false);

  const card = {backgroundColor: c.panel, borderRadius: 18, padding: 16, borderWidth: 1, borderColor: c.line};
  const input = {
    borderWidth: 1,
    borderColor: c.line,
    backgroundColor: c.bg,
    color: c.ink,
    borderRadius: 12,
    padding: 12,
    fontSize: 16,
  };

  const refreshOutbox = async (pc: PairedPc) => {
    setBusy('Đang kiểm tra tệp từ PC…');
    try {
      await pingPc(pc);
      const items = await fetchPcOutbox(pc);
      setOutbox(items);
      setStatus(items.length ? `Đã kết nối · ${items.length} tệp chờ tải từ PC` : 'Đã kết nối · Sẵn sàng gửi & nhận tệp.');
    } catch (e) {
      setStatus(errMsg(e));
    } finally {
      setBusy('');
    }
  };

  useEffect(() => {
    if (pairedPc) {
      setIp(pairedPc.ip);
      setPort(String(pairedPc.port));
    }
    if (visible && pairedPc && Platform.OS === 'android') {
      void refreshOutbox(pairedPc);
    } else if (!visible) {
      setScanningQr(false);
      setShowAllDocs(false);
      qrLock.current = false;
    }
  }, [visible, pairedPc?.ip, pairedPc?.port, pairedPc?.token]);

  const doPair = async (targetIp: string, targetPort: number, targetPin: string) => {
    setBusy('Đang ghép nối với máy tính…');
    try {
      const pc = await pairWithPc(targetIp, targetPort, targetPin);
      onPairedChange(pc);
      setPin('');
      setScanningQr(false);
      setStatus(`Đã ghép nối với ${pc.pcName} (${pc.ip}:${pc.port}).`);
      const items = await fetchPcOutbox(pc).catch(() => []);
      setOutbox(items);
    } catch (e) {
      Alert.alert('Không ghép nối được', errMsg(e));
    } finally {
      setBusy('');
      qrLock.current = false;
    }
  };

  const openQr = async () => {
    if (!permission?.granted) {
      const granted = await requestPermission();
      if (!granted.granted) {
        Alert.alert('Cần quyền camera', 'Hãy cấp quyền camera để quét mã QR trên PC Tool.');
        return;
      }
    }
    qrLock.current = false;
    setScanningQr(true);
  };

  const onQrScanned = ({data}: {data: string}) => {
    if (qrLock.current) return;
    const parsed = parsePairQr(data);
    if (!parsed) return;
    qrLock.current = true;
    setIp(parsed.ip);
    setPort(String(parsed.port));
    setPin(parsed.pin);
    void doPair(parsed.ip, parsed.port, parsed.pin);
  };

  const sendPickedBatch = async (files: PickedFile[]) => {
    if (!pairedPc || !files.length) return;
    setBusy(`Đang gửi ${files.length} tệp sang ${pairedPc.pcName}…`);
    try {
      const {sent, failed} = await uploadBatchToPc(pairedPc, files, (idx, total, name) => {
        setBusy(`Đang gửi (${idx}/${total}): ${name}`);
      });
      if (sent.length) {
        onSentItems(sent);
        setStatus(`Đã gửi ${sent.length} tệp sang ${pairedPc.pcName} (đã xác minh SHA-256).`);
      }
      if (sent.length && !failed.length) {
        Alert.alert(
          'Đã gửi sang ' + pairedPc.pcName,
          `Đã truyền ${sent.length} tệp thành công:\n` + sent.map(s => '• ' + s.name).join('\n')
        );
      } else if (sent.length && failed.length) {
        Alert.alert(
          'Gửi xong một phần',
          `Thành công: ${sent.length} tệp.\nThất bại (${failed.length}):\n` +
            failed.map(f => `• ${f.name}: ${f.error}`).join('\n')
        );
      } else if (failed.length) {
        Alert.alert('Gửi tệp thất bại', failed.map(f => `• ${f.name}: ${f.error}`).join('\n'));
      }
    } catch (e) {
      Alert.alert('Không gửi được tệp', errMsg(e));
    } finally {
      setBusy('');
    }
  };

  const pickAndSendFiles = async () => {
    if (!pairedPc) return;
    try {
      const files = await pickDeviceFiles();
      if (!files.length) return;
      await sendPickedBatch(files);
    } catch (e) {
      Alert.alert('Không chọn được tệp', errMsg(e));
    }
  };

  const pickAndSendPhotos = async () => {
    if (!pairedPc) return;
    try {
      const perm = await Picker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Cần quyền thư viện ảnh', 'Hãy cấp quyền truy cập ảnh để chọn ảnh gửi sang PC.');
        return;
      }
      const res = await Picker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsMultipleSelection: true,
        quality: 1,
      });
      if (res.canceled || !res.assets.length) return;
      const files: PickedFile[] = res.assets.map((asset, i) => ({
        uri: asset.uri,
        name: pickDisplayName(asset.fileName, asset.uri, i, 'jpg'),
        size: asset.fileSize ?? 0,
        mime: asset.mimeType ?? 'image/jpeg',
      }));
      await sendPickedBatch(files);
    } catch (e) {
      Alert.alert('Không chọn được ảnh', errMsg(e));
    }
  };

  const sendSingleDoc = async (doc: Doc) => {
    if (!pairedPc) return;
    setBusy('Đang xuất PDF: ' + doc.name);
    try {
      const item = await onSendDoc(doc, msg => setBusy(msg));
      setStatus(`Đã gửi "${item.name}" sang ${pairedPc.pcName}.`);
      Alert.alert('Đã gửi sang ' + pairedPc.pcName, `Đã truyền tệp PDF "${item.name}" (đã xác minh SHA-256).`);
    } catch (e) {
      Alert.alert('Không gửi được tài liệu', errMsg(e));
    } finally {
      setBusy('');
    }
  };

  const downloadItem = async (item: OutboxItem) => {
    if (!pairedPc) return;
    setBusy('Đang tải ' + item.name + '…');
    try {
      const downloaded = await downloadOutboxItem(pairedPc, item);
      if (isImageFile(downloaded.name, item.mime)) {
        await onReceiveImage(downloaded.uri, downloaded.name);
        Alert.alert('Đã nhận ảnh từ PC', `Đã nhập "${downloaded.name}" vào thư viện CAMSCAN.`);
      } else if (isPdfFile(downloaded.name, item.mime)) {
        await onReceivePdf(downloaded.uri, downloaded.name);
      } else {
        await onReceiveOther(downloaded.uri, downloaded.name);
      }
      await refreshOutbox(pairedPc);
    } catch (e) {
      Alert.alert('Tải tệp thất bại', errMsg(e));
    } finally {
      setBusy('');
    }
  };

  const disconnect = () => {
    Alert.alert('Ngắt kết nối PC?', 'Bạn sẽ cần quét QR hoặc nhập mã PIN lại cho lần kết nối sau.', [
      {text: 'Hủy', style: 'cancel'},
      {
        text: 'Ngắt kết nối',
        style: 'destructive',
        onPress: () => {
          savePairedPc(null);
          onPairedChange(null);
          setOutbox([]);
          setStatus('Đã ngắt kết nối máy tính.');
        },
      },
    ]);
  };

  const sendableDocs = docs.filter(d => d.pages.length > 0);
  const shownDocs = showAllDocs ? sendableDocs : sendableDocs.slice(0, 4);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={() => !busy && onClose()}>
      <SafeAreaView style={{flex: 1, backgroundColor: c.bg}}>
        <ScrollView contentContainerStyle={{padding: 20, gap: 16}}>
          <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'}}>
            <Text style={{color: c.ink, fontSize: 22, fontWeight: '800'}}>Kết nối PC Tool Rust</Text>
            <IconButton icon="close" iconColor={c.ink} disabled={!!busy} onPress={onClose} accessibilityLabel="Đóng" />
          </View>

          <Text style={{color: c.muted, fontSize: 14, lineHeight: 20}}>
            Truyền tệp trực tiếp 2 chiều trong cùng mạng Wi-Fi / LAN hoặc điểm phát sóng (Hotspot). Không cần Internet, không gửi lên đám mây.
          </Text>

          {Platform.OS !== 'android' ? (
            <View style={card}>
              <Text style={{color: c.ink, fontWeight: '700'}}>Hiện hỗ trợ Android</Text>
              <Text style={{color: c.muted, marginTop: 6}}>Phiên bản iOS sẽ được bổ sung sau khi build trên Mac.</Text>
            </View>
          ) : (
            <>
              {pairedPc && (
                <View style={{...card, gap: 10, borderColor: c.primary}}>
                  <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'}}>
                    <View style={{flex: 1}}>
                      <Text style={{color: c.primary, fontSize: 12, fontWeight: '700'}}>ĐÃ GHÉP NỐI</Text>
                      <Text style={{color: c.ink, fontSize: 18, fontWeight: '800'}}>{pairedPc.pcName}</Text>
                      <Text style={{color: c.muted, fontSize: 13}}>
                        {pairedPc.ip}:{pairedPc.port}
                      </Text>
                    </View>
                    <Button mode="text" textColor="#c93b4b" disabled={!!busy} onPress={disconnect}>
                      Ngắt
                    </Button>
                  </View>
                  {!!status && <Text style={{color: c.muted, fontSize: 13}}>{status}</Text>}
                  <Button
                    mode="contained-tonal"
                    icon="refresh"
                    disabled={!!busy}
                    onPress={() => void refreshOutbox(pairedPc)}
                  >
                    Làm mới kết nối & hộp thư PC
                  </Button>
                </View>
              )}

              {pairedPc && (
                <View style={{...card, gap: 12}}>
                  <Text style={{color: c.ink, fontSize: 18, fontWeight: '800'}}>
                    Gửi nhanh từ điện thoại sang PC
                  </Text>
                  <Text style={{color: c.muted, fontSize: 13}}>
                    Chọn 1 hoặc nhiều tệp bất kỳ trên máy (PDF, Word, Excel, ảnh, ZIP…) để gửi thẳng vào thư mục nhận trên {pairedPc.pcName}.
                  </Text>
                  <Button
                    mode="contained"
                    icon="file-upload-outline"
                    buttonColor={c.primary}
                    textColor={c.on}
                    disabled={!!busy}
                    contentStyle={{minHeight: 46}}
                    onPress={() => void pickAndSendFiles()}
                  >
                    Chọn tệp trên máy gửi sang PC
                  </Button>
                  <Button
                    mode="contained-tonal"
                    icon="image-multiple-outline"
                    disabled={!!busy}
                    contentStyle={{minHeight: 44}}
                    onPress={() => void pickAndSendPhotos()}
                  >
                    Chọn ảnh từ thư viện gửi sang PC
                  </Button>

                  {sendableDocs.length > 0 && (
                    <View style={{gap: 8, marginTop: 4}}>
                      <Text style={{color: c.ink, fontSize: 15, fontWeight: '700'}}>
                        Gửi nhanh tài liệu đã scan (PDF)
                      </Text>
                      {shownDocs.map(doc => (
                        <View
                          key={doc.id}
                          style={{
                            padding: 10,
                            borderRadius: 12,
                            backgroundColor: c.soft,
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 10,
                          }}
                        >
                          <View style={{flex: 1}}>
                            <Text style={{color: c.ink, fontWeight: '700'}} numberOfLines={1}>
                              {doc.name}
                            </Text>
                            <Text style={{color: c.muted, fontSize: 12}}>
                              {doc.pages.length} trang · tự xuất PDF A4
                            </Text>
                          </View>
                          <Button
                            mode="contained"
                            compact
                            icon="send"
                            buttonColor={c.primary}
                            textColor={c.on}
                            disabled={!!busy}
                            onPress={() => void sendSingleDoc(doc)}
                          >
                            Gửi PDF
                          </Button>
                        </View>
                      ))}
                      {sendableDocs.length > 4 && (
                        <Button mode="text" compact onPress={() => setShowAllDocs(v => !v)}>
                          {showAllDocs ? 'Thu gọn' : `Xem thêm ${sendableDocs.length - 4} tài liệu`}
                        </Button>
                      )}
                    </View>
                  )}

                  {recentSent.length > 0 && (
                    <View style={{gap: 6, marginTop: 4}}>
                      <Text style={{color: c.ink, fontSize: 14, fontWeight: '700'}}>
                        Đã gửi sang PC gần đây ({recentSent.length})
                      </Text>
                      {recentSent.slice(0, 6).map(item => (
                        <View
                          key={item.id}
                          style={{
                            paddingVertical: 8,
                            paddingHorizontal: 10,
                            borderRadius: 10,
                            backgroundColor: c.bg,
                            borderWidth: 1,
                            borderColor: c.line,
                          }}
                        >
                          <Text style={{color: c.ink, fontWeight: '600', fontSize: 13}} numberOfLines={1}>
                            {item.name}
                          </Text>
                          <Text style={{color: c.muted, fontSize: 12}}>
                            {formatBytes(item.size)} · Đã xác minh SHA-256
                          </Text>
                        </View>
                      ))}
                    </View>
                  )}
                </View>
              )}

              {pairedPc && (
                <View style={{...card, gap: 10}}>
                  <Text style={{color: c.ink, fontSize: 18, fontWeight: '800'}}>Tệp từ PC gửi sang ({outbox.length})</Text>
                  {outbox.length === 0 ? (
                    <Text style={{color: c.muted, fontSize: 14}}>
                      Trên PC Tool Rust → mở mục "Kết nối điện thoại" → chọn tệp để gửi sang điện thoại, sau đó bấm Làm mới.
                    </Text>
                  ) : (
                    outbox.map(item => (
                      <View
                        key={item.id}
                        style={{
                          padding: 12,
                          borderRadius: 12,
                          backgroundColor: c.soft,
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 10,
                        }}
                      >
                        <View style={{flex: 1}}>
                          <Text style={{color: c.ink, fontWeight: '700'}} numberOfLines={2}>
                            {item.name}
                          </Text>
                          <Text style={{color: c.muted, fontSize: 12}}>
                            {formatBytes(item.size)} · SHA-256 kiểm toàn vẹn
                          </Text>
                        </View>
                        <Button
                          mode="contained"
                          compact
                          buttonColor={c.primary}
                          textColor={c.on}
                          disabled={!!busy}
                          onPress={() => void downloadItem(item)}
                        >
                          Tải về
                        </Button>
                      </View>
                    ))
                  )}
                </View>
              )}

              {scanningQr ? (
                <View style={{...card, gap: 12}}>
                  <Text style={{color: c.ink, fontWeight: '700', fontSize: 16}}>Quét mã QR trên PC Tool Rust</Text>
                  <View style={styles.qrBox}>
                    <CameraView
                      style={StyleSheet.absoluteFill}
                      facing="back"
                      barcodeScannerSettings={{barcodeTypes: ['qr']}}
                      onBarcodeScanned={onQrScanned}
                    />
                  </View>
                  <Button mode="contained-tonal" onPress={() => setScanningQr(false)}>
                    Hủy quét QR
                  </Button>
                </View>
              ) : (
                <View style={{...card, gap: 12}}>
                  <Text style={{color: c.ink, fontSize: 18, fontWeight: '800'}}>
                    {pairedPc ? 'Ghép nối máy tính khác' : 'Ghép nối với máy tính'}
                  </Text>
                  <Button
                    mode="contained"
                    icon="qrcode-scan"
                    buttonColor={c.primary}
                    textColor={c.on}
                    disabled={!!busy}
                    onPress={() => void openQr()}
                  >
                    Quét mã QR trên PC Tool
                  </Button>
                  <Text style={{color: c.muted, fontSize: 13}}>Hoặc nhập thủ công thông tin hiển thị trên PC:</Text>
                  <TextInput
                    style={input}
                    value={ip}
                    onChangeText={setIp}
                    placeholder="Địa chỉ IP LAN (vd: 192.168.1.20)"
                    placeholderTextColor={c.muted}
                    keyboardType="numeric"
                    autoCapitalize="none"
                  />
                  <View style={{flexDirection: 'row', gap: 10}}>
                    <TextInput
                      style={{...input, flex: 1}}
                      value={port}
                      onChangeText={setPort}
                      placeholder="Cổng (53318)"
                      placeholderTextColor={c.muted}
                      keyboardType="number-pad"
                    />
                    <TextInput
                      style={{...input, flex: 1}}
                      value={pin}
                      onChangeText={setPin}
                      placeholder="Mã PIN 6 số"
                      placeholderTextColor={c.muted}
                      keyboardType="number-pad"
                      maxLength={6}
                    />
                  </View>
                  <Button
                    mode="contained-tonal"
                    icon="link-variant"
                    disabled={!!busy || !ip.trim() || pin.trim().length !== 6}
                    onPress={() => void doPair(ip, Number(port) || DEFAULT_CONNECT_PORT, pin)}
                  >
                    Ghép nối bằng PIN
                  </Button>
                </View>
              )}

              {!!busy && (
                <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, padding: 8}}>
                  <ActivityIndicator color={c.primary} />
                  <Text style={{color: c.ink, fontWeight: '600'}}>{busy}</Text>
                </View>
              )}
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  qrBox: {
    height: 260,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: '#0c1821',
  },
});
