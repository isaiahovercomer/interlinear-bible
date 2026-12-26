// Cloudflare Pages 進階模式：
// 1) /data/index/* 代理至 interlinear-bible-index（避開單一 Pages 專案 20,000 檔上限）
// 2) /api/ministry-refs 串接官方恢復本註解與臺灣福音書房生命讀經（7 天邊緣快取）
import { onRequestGet as ministryRefsGet } from './functions/api/ministry-refs.js';

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === '/api/ministry-refs' && request.method === 'GET') {
      return ministryRefsGet({ request, env, waitUntil: ctx?.waitUntil?.bind(ctx) });
    }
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
