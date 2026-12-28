import { api } from './api.mjs'
import seed from './catalog.json'
import home from './index.html?raw'
import admin from './admin.html?raw'

export function dispatch(request, env) {
  const url = new URL(request.url),
    p = url.pathname
  if (p.startsWith('/api/') || p.startsWith('/media/')) return api(request, env, seed)
  if (!['/', '/index.html', '/admin', '/admin/', '/admin.html'].includes(p)) return null
  const isAdmin = p.startsWith('/admin')
  const html = (isAdmin ? admin : home).replace('<head>', '<head><base href="/">')
  return new Response(html, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Permissions-Policy': 'geolocation=(),microphone=(),camera=()',
      'Content-Security-Policy':
        "default-src 'self'; img-src 'self' data: blob:; font-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
      ...(isAdmin ? { 'X-Robots-Tag': 'noindex, nofollow' } : {})
    }
  })
}
