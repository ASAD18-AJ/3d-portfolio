import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'

function adminEntry() {
  const rewrite = (server) => {
    server.middlewares.use((request, _response, next) => {
      const path = request.url.split('?')[0]
      if (['GET', 'HEAD'].includes(request.method) && request.headers.accept?.includes('text/html') &&
        (path === '/admin' || path.startsWith('/admin/'))) {
        request.url = '/admin/index.html'
      }
      next()
    })
  }
  return { name: 'portfolio-admin-entry', configureServer: rewrite, configurePreviewServer: rewrite }
}

export default defineConfig({
  plugins: [
    adminEntry(),
    tailwindcss(),
  ],
  build: {
    rollupOptions: {
      input: {
        portfolio: fileURLToPath(new URL('./index.html', import.meta.url)),
        admin: fileURLToPath(new URL('./admin/index.html', import.meta.url)),
      },
    },
  },
})
