/** 界面自测专用服务：npx vite --config src/ui/build/vite.config.ts。缓存放自己的目录，不和主程的服务抢同一份；关掉热更新，别人改文件时截图不会被打断 */
import { defineConfig } from 'vite';
const root = decodeURIComponent(new URL('../../../', import.meta.url).pathname).replace(/^\/(?=[A-Za-z]:)/, '');
export default defineConfig({ root, base: './', cacheDir: root + 'logs/ui/.vite', server: { host: '127.0.0.1', port: 5723, strictPort: true, hmr: false } });
