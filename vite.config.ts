import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `npm run build` tạo bản web bình thường trong dist/.
// `npm run build:single` gom tất cả vào một file HTML duy nhất trong dist-single/.
export default defineConfig(({ mode }) => {
  const single = mode === 'single';
  return {
    base: './',
    server: { hmr: mode === 'lab' ? false : undefined }, // lab: không tự tải lại, dùng khi chụp ảnh kiểm tra
    publicDir: single ? false : 'public', // dữ liệu thành phố Tokyo (public/tokyo) không gom vào một tệp được
    plugins: single ? [viteSingleFile()] : [],
    build: {
      outDir: single ? 'dist-single' : 'dist',
      chunkSizeWarningLimit: 1200,
    },
  };
});
