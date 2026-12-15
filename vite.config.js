import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'

function portfolioEntries() {
  const rewrite = (server) => {
    server.middlewares.use((request, _response, next) => {
      const path = request.url.split('?')[0]
      if (['GET', 'HEAD'].includes(request.method) && request.headers.accept?.includes('text/html')) {
        const entry = ['/admin', '/blog'].find((route) => path === route || path.startsWith(`${route}/`))
        if (entry) request.url = `${entry}/index.html`
      }
      next()
    })
  }
  return { name: 'portfolio-html-entries', configureServer: rewrite, configurePreviewServer: rewrite }
}

export default defineConfig({
  plugins: [
    portfolioEntries(),
    tailwindcss(),
  ],
  build: {
    rollupOptions: {
      input: {
        portfolio: fileURLToPath(new URL('./index.html', import.meta.url)),
        admin: fileURLToPath(new URL('./admin/index.html', import.meta.url)),
        blog: fileURLToPath(new URL('./blog/index.html', import.meta.url)),
      },
    },
  },
})
