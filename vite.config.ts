import { defineConfig } from 'vite';

export default defineConfig({
  // 打乱库会自行创建模块 Worker，开发服务需保留其相对入口路径。
  optimizeDeps: {
    exclude: ['cubing/scramble', 'cubing/search'],
    // 求解时才导入模型，启动开发服务时先预构建，避免第一次求解触发整页重载。
    include: ['cubing/kpuzzle', 'cubing/puzzles'],
  },
  worker: { format: 'es' },
  // Worker 与页面共享代码块，集中输出样式以避免在 Worker 里访问 document。
  build: {
    modulePreload: false,
    cssCodeSplit: false,
    rollupOptions: {
      output: {
        // 动态导入助手可供 Worker 共享，但训练入口自身只能在页面执行。
        manualChunks(id) {
          if (id.includes('vite/preload-helper')) return 'module-loader';
        },
      },
    },
  },
});
