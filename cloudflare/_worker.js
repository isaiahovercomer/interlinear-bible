// Cloudflare Pages 進階模式：/data/index/* 太多檔案（16,970 個），超過單一 Pages 專案 20,000 檔上限，
// 所以另放在 interlinear-bible-index 專案，這裡同源代理，前端（CSP connect-src 'self'、Service Worker）完全不用改。
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/data/index/')) {
      const rest = url.pathname.slice('/data/index/'.length);
      const upstream = await fetch('https://interlinear-bible-index.pages.dev/' + rest, {
        cf: { cacheEverything: true, cacheTtl: 86400 },
      });
      const headers = new Headers(upstream.headers);
      headers.set('cache-control', 'public, max-age=3600');
      return new Response(upstream.body, { status: upstream.status, headers });
    }
    return env.ASSETS.fetch(request);
  },
};
