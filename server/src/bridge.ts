import { Router } from 'express';
import https from 'https';

type Channel = { id: string; title: string; uploads: string };
type Card = { id: string; title: string; url: string; publishedAt: string };
const cache = new Map<string, { expires: number; value: unknown }>();
const pending = new Map<string, Promise<any>>();
const requests = new Map<number, { start: number; count: number }>();

export function parseChannel(input: string): { id?: string; forHandle?: string } {
  let value = input.trim();
  if (value.length > 250) throw new Error('INVALID_CHANNEL');
  if (/^https:\/\//i.test(value)) {
    const url = new URL(value);
    if (!['youtube.com', 'www.youtube.com', 'm.youtube.com'].includes(url.hostname) || url.port || url.username || url.password) throw new Error('INVALID_CHANNEL');
    value = decodeURIComponent(url.pathname.replace(/^\/channel\//, '').replace(/^\//, '').replace(/\/$/, ''));
  }
  if (/^UC[\w-]{22}$/.test(value)) return { id: value };
  if (/^@[\p{L}\p{N}_.-]{3,30}$/u.test(value)) return { forHandle: value };
  throw new Error('INVALID_CHANNEL');
}

async function google(resource: string, params: Record<string, string>): Promise<any> {
  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey) throw new Error('NOT_CONFIGURED');
  const key = resource + JSON.stringify(params);
  const hit = cache.get(key);
  if (hit && hit.expires > Date.now()) return hit.value;
  if (pending.has(key)) return pending.get(key);
  const operation = new Promise<any>((resolve, reject) => {
    const query = new URLSearchParams({ ...params, key: apiKey });
    const req = https.get(`https://www.googleapis.com/youtube/v3/${resource}?${query}`, res => {
      let body = '';
      res.on('data', chunk => {
        body += chunk;
        if (body.length > 512000) req.destroy(new Error('UPSTREAM_ERROR'));
      });
      res.on('error', () => reject(new Error('UPSTREAM_ERROR')));
      res.on('end', () => {
        if (res.statusCode !== 200) return reject(new Error('UPSTREAM_ERROR'));
        try { resolve(JSON.parse(body)); } catch { reject(new Error('UPSTREAM_ERROR')); }
      });
    });
    req.setTimeout(8000, () => req.destroy(new Error('UPSTREAM_ERROR')));
    req.on('error', () => reject(new Error('UPSTREAM_ERROR')));
  }).then(value => {
    if (cache.size >= 500) cache.delete(cache.keys().next().value!);
    cache.set(key, { value, expires: Date.now() + 10 * 60 * 1000 });
    return value;
  }).finally(() => pending.delete(key));
  pending.set(key, operation);
  return operation;
}

export const bridgeRouter = Router();
bridgeRouter.use((req, res, next) => {
  res.setHeader('Cache-Control', 'private, no-store');
  const user = req.authUserId;
  if (!user) return res.status(401).json({ error: 'UNAUTHORIZED' });
  const now = Date.now();
  for (const [id, entry] of requests) if (now - entry.start > 60000) requests.delete(id);
  const entry = requests.get(user) || { start: now, count: 0 };
  entry.count += 1;
  requests.set(user, entry);
  if (entry.count > 30) return res.status(429).json({ error: 'RATE_LIMITED' });
  if (!process.env.YOUTUBE_API_KEY) return res.status(503).json({ error: 'NOT_CONFIGURED' });
  next();
});

bridgeRouter.get('/youtube', async (req, res) => {
  try {
    const filter = parseChannel(String(req.query.channel || ''));
    const data = await google('channels', { part: 'snippet,contentDetails', ...filter });
    const item = data.items?.[0];
    if (!item?.contentDetails?.relatedPlaylists?.uploads) return res.status(404).json({ error: 'CHANNEL_NOT_FOUND' });
    const channel: Channel = { id: item.id, title: item.snippet.title, uploads: item.contentDetails.relatedPlaylists.uploads };
    const videos = await google('playlistItems', { part: 'snippet,contentDetails', playlistId: channel.uploads, maxResults: '10' });
    const cards: Card[] = (videos.items || []).flatMap((video: any) => {
      const id = video.contentDetails?.videoId;
      const publishedAt = video.contentDetails?.videoPublishedAt;
      if (!/^[\w-]{11}$/.test(id || '') || !Number.isFinite(Date.parse(publishedAt))) return [];
      return [{ id: `youtube:${id}`, title: video.snippet.title, url: `https://www.youtube.com/watch?v=${id}`, publishedAt }];
    });
    return res.json({ channel: { id: channel.id, title: channel.title }, cards });
  } catch (error) {
    const code = error instanceof Error ? error.message : 'UPSTREAM_ERROR';
    return res.status(code === 'INVALID_CHANNEL' ? 400 : code === 'NOT_CONFIGURED' ? 503 : 502).json({ error: ['INVALID_CHANNEL', 'NOT_CONFIGURED'].includes(code) ? code : 'UPSTREAM_ERROR' });
  }
});
