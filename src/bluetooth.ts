import { connectSmartCube, type SmartCubeConnection, type SmartCubeEvent } from 'smartcube-web-bluetooth';

interface BluetoothOptions {
  signal: AbortSignal;
  onStatus: (status: string) => void;
  askAddress: (name: string) => Promise<string | null>;
  deviceName?: string;
}

// 保留厂商库的英文诊断细节，但将界面常见状态统一成简短中文。
const messages: Record<string, string> = {
  'Select your cube…': '请在浏览器中选择你的魔方。',
  'Reading advertisements…': '正在读取魔方广播信息…',
  'Connecting…': '正在连接魔方…',
  'Verifying connection…': '正在验证魔方数据…',
};

/** 统一入口负责浏览器配对，上层只接收连接对象和标准事件。 */
export function attachCube(options: BluetoothOptions): Promise<SmartCubeConnection> {
  if (!navigator.bluetooth) {
    return Promise.reject(new Error('当前环境无法使用 Web Bluetooth。请使用支持蓝牙的 Chrome 或 Edge，并通过 HTTPS 或 localhost 打开。'));
  }
  return connectSmartCube({
    signal: options.signal,
    deviceName: options.deviceName,
    onStatus: (status) => options.onStatus(messages[status] ?? '正在识别魔方…'),
    // 第一次回调只询问是否已有地址。先让驱动读取广播，最后一次回调才打开输入框。
    macAddressProvider: (device, isFallbackCall) => isFallbackCall
      ? options.askAddress(device.name ?? '蓝牙魔方')
      : Promise.resolve(null),
  });
}

/** 对外只保留一个解订阅动作，设备断开和切换模式共用回收路径。 */
export function observeCube(connection: SmartCubeConnection, onEvent: (event: SmartCubeEvent) => void): () => void {
  const subscription = connection.events$.subscribe({
    next: onEvent,
    error: () => onEvent({ type: 'DISCONNECT', timestamp: performance.now() }),
    complete: () => onEvent({ type: 'DISCONNECT', timestamp: performance.now() }),
  });
  return () => subscription.unsubscribe();
}

/** 已开启的连接可能仍依赖用户唤醒魔方后才发送状态。 */
export async function requestCubeState(connection: SmartCubeConnection): Promise<void> {
  if (connection.capabilities.facelets) await connection.sendCommand({ type: 'REQUEST_FACELETS' });
}

/** 连接失败文案提供可以直接执行的恢复动作。 */
export function bluetoothError(error: unknown): string {
  if (error instanceof DOMException && ['NotFoundError', 'AbortError'].includes(error.name)) return '未选中魔方。唤醒设备后可以重新连接。';
  if (error instanceof Error && /MAC address/i.test(error.message)) return '未能获取或验证魔方地址。可以在 Windows 的 Chrome 蓝牙诊断页或 Android 的 nRF Connect 中扫描，再重新连接。';
  if (error instanceof Error && /protocol/i.test(error.message)) return '找不到适配协议。请确认选中的是支持的三阶智能魔方。';
  if (error instanceof Error && /Web Bluetooth/.test(error.message)) return error.message;
  return '连接失败。请唤醒魔方、断开它与其他 App 的连接，再重试。';
}
