const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('__MAZY_DESKTOP__', {
  isDesktop: true,
  platform: process.platform,
});
