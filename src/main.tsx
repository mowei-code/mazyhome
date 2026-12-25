import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

// iPad / 觸控裝置友善增強：點擊數字輸入框自動全選內容，直接輸入即可覆蓋舊數字
if (typeof document !== 'undefined') {
  document.addEventListener(
    'focusin',
    (e) => {
      const target = e.target as HTMLElement | null;
      if (target && target.tagName === 'INPUT') {
        const input = target as HTMLInputElement;
        if (input.type === 'number' && !input.readOnly && !input.disabled) {
          requestAnimationFrame(() => {
            try {
              input.select();
            } catch {
              // 忽略不支援 select 的情況
            }
          });
        }
      }
    },
    true
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
