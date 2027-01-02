import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

function getLocalLanIp(): string {
  const nets = os.networkInterfaces();
  let fallback = '';
  for (const [name, addrs] of Object.entries(nets)) {
    if (!addrs) continue;
    const lower = name.toLowerCase();
    const isVirtual =
      lower.includes('wsl') ||
      lower.includes('vethernet') ||
      lower.includes('tailscale') ||
      lower.includes('docker') ||
      lower.includes('vmware');
    for (const addr of addrs) {
      if (addr.family === 'IPv4' && !addr.internal) {
        if (!isVirtual && addr.address.startsWith('192.168.')) {
          return addr.address;
        }
        if (!isVirtual && !fallback) {
          fallback = addr.address;
        }
      }
    }
  }
  return fallback;
}

function formatNow(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function bumpVersionJson(versionFile: string) {
  try {
    if (!fs.existsSync(versionFile)) return;
    const raw = fs.readFileSync(versionFile, 'utf-8');
    const data = JSON.parse(raw) as {
      version: string;
      buildDate: string;
      studio: string;
      email: string;
      copyright: string;
      owner: string;
    };
    const parts = String(data.version || '1.6.5').split('.');
    const last = parseInt(parts[parts.length - 1] || '0', 10);
    parts[parts.length - 1] = String(Number.isNaN(last) ? 1 : last + 1);
    data.version = parts.join('.');
    data.buildDate = formatNow();
    fs.writeFileSync(versionFile, JSON.stringify(data, null, 2) + '\n', 'utf-8');
  } catch {
    // 忽略版本檔案暫時性寫入衝突
  }
}

/**
 * imazylab 自動版本管理外掛：
 * 當程式碼存檔 (HMR) 或重新建置時，自動將版號末碼 +1 並更新開發日期
 */
function imazylabAutoVersionPlugin(): Plugin {
  const versionFile = path.resolve(__dirname, 'src/version.json');
  let lastBumpAt = 0;

  return {
    name: 'imazylab-auto-version',
    buildStart() {
      const now = Date.now();
      if (now - lastBumpAt > 2000) {
        lastBumpAt = now;
        bumpVersionJson(versionFile);
      }
    },
    handleHotUpdate(ctx) {
      if (ctx.file.replace(/\\/g, '/').endsWith('/src/version.json')) {
        return;
      }
      const now = Date.now();
      if (now - lastBumpAt > 3000) {
        lastBumpAt = now;
        bumpVersionJson(versionFile);
      }
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  base: process.env.ELECTRON_BUILD === '1' ? './' : '/',
  plugins: [react(), imazylabAutoVersionPlugin()],
  define: {
    __LOCAL_LAN_IP__: JSON.stringify(getLocalLanIp()),
  },
});
