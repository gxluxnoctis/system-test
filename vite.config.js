import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // 상대 경로로 빌드해 GitHub Pages의 /저장소이름/ 아래에서도 동작하게 한다
  base: './',
})
