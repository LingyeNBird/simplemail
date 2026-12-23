import type { PrivacySettings } from '@/context/privacy-context'

export interface EmailPrivacyReport {
  html: string
  blockedTrackers: number
  blockedImages: number
  blockedExternalCss: number
  cleanedLinks: number
  hasBlockedRemoteContent: boolean
}

const TRACKING_PARAM_PREFIXES = ['utm_', 'hsa_', 'oly_', 'vero_', 'wicked']
const TRACKING_PARAM_EXACT = new Set([
  'fbclid',
  'gclid',
  'gbraid',
  'wbraid',
  'dclid',
  'msclkid',
  'yclid',
  'igshid',
  'mc_cid',
  'mc_eid',
  'mkt_tok',
  '_hsenc',
  '_hsmi',
  'hsctatracking',
  'spm',
  'ref_src',
  'ref_url',
  's_cid',
  'rb_clickid',
])

const TRACKER_URL_HINT =
  /(track|tracker|pixel|beacon|open\.gif|1x1|analytics|mailtrack|sendgrid\.net\/wf\/open|mailchimp|list-manage|hubspot|click\.|telemetry)/i

function isRemoteUrl(raw?: string | null): boolean {
  if (!raw) return false
  const trimmed = raw.trim().toLowerCase()
  return trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('//')
}

function isLikelyTrackerImage(img: Element, src: string): boolean {
  const widthAttr = Number(img.getAttribute('width'))
  const heightAttr = Number(img.getAttribute('height'))
  if (
    (!Number.isNaN(widthAttr) && widthAttr > 0 && widthAttr <= 3) ||
    (!Number.isNaN(heightAttr) && heightAttr > 0 && heightAttr <= 3)
  ) {
    return true
  }
  const style = (img.getAttribute('style') || '').toLowerCase()
  if (
    style.includes('display:none') ||
    style.includes('display: none') ||
    style.includes('opacity:0') ||
    style.includes('opacity: 0') ||
    style.includes('visibility:hidden') ||
    /width\s*:\s*[01]px/.test(style) ||
    /height\s*:\s*[01]px/.test(style)
  ) {
    return true
  }
  return TRACKER_URL_HINT.test(src)
}

function cleanTrackingUrl(href: string): { url: string; changed: boolean } {
  try {
    const parsed = new URL(href)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { url: href, changed: false }
    }
    const keys = Array.from(parsed.searchParams.keys())
    let changed = false
    for (const key of keys) {
      const low = key.toLowerCase()
      if (
        TRACKING_PARAM_EXACT.has(low) ||
        TRACKING_PARAM_PREFIXES.some((prefix) => low.startsWith(prefix))
      ) {
        parsed.searchParams.delete(key)
        changed = true
      }
    }
    return { url: changed ? parsed.toString() : href, changed }
  } catch {
    return { url: href, changed: false }
  }
}

function stripRemoteUrlsFromCss(cssText: string): { css: string; removedCount: number } {
  let removedCount = 0
  let cleaned = cssText.replace(/@import\s+[^;]+;?/gi, () => {
    removedCount++
    return ''
  })
  cleaned = cleaned.replace(/url\(\s*(['"]?)(https?:\/\/|\/\/)[^)]+\1\s*\)/gi, () => {
    removedCount++
    return 'none'
  })
  return { css: cleaned, removedCount }
}

/**
 * Pure frontend email anti-tracking & HTML sanitization pipeline.
 * Uses DOMParser (no network requests during parsing) + strict CSP meta injection.
 */
export function processEmailHtml(
  rawHtml: string,
  settings: PrivacySettings,
  options?: { disableAntiTracking?: boolean }
): EmailPrivacyReport {
  const shouldBlockRemote = settings.blockRemoteImages && !options?.disableAntiTracking
  const shouldStripLinks = settings.stripTrackingParams && !options?.disableAntiTracking

  let blockedTrackers = 0
  let blockedImages = 0
  let blockedExternalCss = 0
  let cleanedLinks = 0

  const parser = new DOMParser()
  const doc = parser.parseFromString(rawHtml || '', 'text/html')

  // 1. Always strip active/dangerous elements & inline event handlers
  doc.querySelectorAll('script, object, embed, applet, base, form[action^="javascript:"]').forEach((el) => {
    el.remove()
  })
  doc.querySelectorAll('*').forEach((el) => {
    for (const attr of Array.from(el.attributes)) {
      if (attr.name.toLowerCase().startsWith('on')) {
        el.removeAttribute(attr.name)
      }
    }
  })

  // 2. Remote images, media, and tracking pixels
  if (shouldBlockRemote) {
    doc.querySelectorAll('img').forEach((img) => {
      const src = img.getAttribute('src') || ''
      const srcset = img.getAttribute('srcset') || ''
      if (isRemoteUrl(src) || isRemoteUrl(srcset)) {
        if (isLikelyTrackerImage(img, src)) {
          blockedTrackers++
          img.remove()
        } else {
          blockedImages++
          const alt = img.getAttribute('alt')?.trim()
          img.removeAttribute('src')
          img.removeAttribute('srcset')
          img.setAttribute(
            'style',
            'display:inline-flex;align-items:center;justify-content:center;padding:6px 10px;border:1px dashed #cbd5e1;border-radius:6px;background:#f8fafc;color:#64748b;font-size:12px;font-family:system-ui,sans-serif;max-width:100%;'
          )
          if (!alt) {
            img.setAttribute('alt', '已拦截远程图片')
          }
        }
      }
    })

    doc.querySelectorAll('source[srcset], source[src], video[src], video[poster], audio[src], iframe[src]').forEach((el) => {
      const src = el.getAttribute('src') || el.getAttribute('srcset') || el.getAttribute('poster')
      if (isRemoteUrl(src)) {
        blockedImages++
        el.removeAttribute('src')
        el.removeAttribute('srcset')
        el.removeAttribute('poster')
      }
    })

    // External stylesheets / preload links
    doc.querySelectorAll('link[href]').forEach((link) => {
      const href = link.getAttribute('href')
      if (isRemoteUrl(href)) {
        blockedExternalCss++
        link.remove()
      }
    })

    // Inline style background-image: url(...)
    doc.querySelectorAll('[style]').forEach((el) => {
      const styleVal = el.getAttribute('style') || ''
      if (/url\(/i.test(styleVal)) {
        const { css, removedCount } = stripRemoteUrlsFromCss(styleVal)
        if (removedCount > 0) {
          blockedImages += removedCount
          el.setAttribute('style', css)
        }
      }
    })

    // <style> tag @import and url(...)
    doc.querySelectorAll('style').forEach((styleEl) => {
      const text = styleEl.textContent || ''
      if (/@import|url\(/i.test(text)) {
        const { css, removedCount } = stripRemoteUrlsFromCss(text)
        if (removedCount > 0) {
          blockedExternalCss += removedCount
          styleEl.textContent = css
        }
      }
    })
  }

  // 3. Link protection (rel=noopener noreferrer + strip tracking query params)
  doc.querySelectorAll('a[href]').forEach((a) => {
    const href = (a.getAttribute('href') || '').trim()
    if (href.toLowerCase().startsWith('javascript:')) {
      a.removeAttribute('href')
      return
    }
    a.setAttribute('target', '_blank')
    a.setAttribute('rel', 'noopener noreferrer')
    if (shouldStripLinks && isRemoteUrl(href)) {
      const { url, changed } = cleanTrackingUrl(href)
      if (changed) {
        a.setAttribute('href', url)
        cleanedLinks++
      }
    }
  })

  // 4. Inject strict CSP & no-referrer meta into <head>
  const head = doc.head || doc.documentElement
  const referrerMeta = doc.createElement('meta')
  referrerMeta.setAttribute('name', 'referrer')
  referrerMeta.setAttribute('content', 'no-referrer')

  const cspMeta = doc.createElement('meta')
  cspMeta.setAttribute('http-equiv', 'Content-Security-Policy')
  cspMeta.setAttribute(
    'content',
    shouldBlockRemote
      ? "default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:;"
      : "default-src 'none'; script-src 'none'; object-src 'none'; frame-src 'none'; style-src 'unsafe-inline' https: http:; img-src data: https: http:; font-src data: https: http:;"
  )

  head.insertBefore(cspMeta, head.firstChild)
  head.insertBefore(referrerMeta, head.firstChild)

  return {
    html: '<!doctype html>' + doc.documentElement.outerHTML,
    blockedTrackers,
    blockedImages,
    blockedExternalCss,
    cleanedLinks,
    hasBlockedRemoteContent: blockedTrackers > 0 || blockedImages > 0 || blockedExternalCss > 0,
  }
}
