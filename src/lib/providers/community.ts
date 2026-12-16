/** Community and social providers: Discord, Reddit, YouTube, Twitch, Telegram, Mastodon. */
import { rawGet, rawSet } from "@/lib/server/cache";
import { SsrfError, assertPublicUrl } from "@/lib/server/guard";
import type { MetricMeta, MetricResult, Provider, ProviderMeta } from "./types";
import { ProviderError, ProviderParamError } from "./types";
import { asNumber, asRecord, asString, envValue, fetchGuardedJson, fetchJson, formatCount } from "./http";

function findMetric(meta: ProviderMeta, id: string): MetricMeta | null {
  return meta.metrics.find((metric) => metric.id === id) ?? null;
}

// ---------------------------------------------------------------------------
// Discord
// ---------------------------------------------------------------------------

const discordMeta: ProviderMeta = {
  id: "discord",
  name: "Discord",
  category: "community",
  description: "Member and online counts for a public Discord invite.",
  docsUrl: "https://discord.com/developers/docs/resources/invite",
  metrics: [
    {
      id: "members",
      name: "Members",
      description: "Approximate total members.",
      params: [{ name: "invite", description: "Invite code (the part after discord.gg/).", example: "discord", required: true }],
      defaultLabel: "discord",
      icon: "discord",
      cacheSeconds: 600,
      example: ["discord"],
    },
    {
      id: "online",
      name: "Online",
      description: "Approximate online members.",
      params: [{ name: "invite", description: "Invite code (the part after discord.gg/).", example: "discord", required: true }],
      defaultLabel: "online",
      icon: "discord",
      cacheSeconds: 300,
      example: ["discord"],
    },
  ],
};

export const discordProvider: Provider = {
  meta: discordMeta,
  metric: (id) => findMetric(discordMeta, id),
  async fetch(metricId, params): Promise<MetricResult> {
    if (!findMetric(discordMeta, metricId)) throw new ProviderParamError(`Unknown Discord metric: ${metricId}`);
    const invite = (params.invite ?? "").trim();
    if (!/^[A-Za-z0-9-]{2,64}$/.test(invite)) throw new ProviderParamError("invalid Discord invite code");
    const data = await fetchJson<unknown>(
      `https://discord.com/api/v10/invites/${encodeURIComponent(invite)}?with_counts=true`,
      { ttlSeconds: metricId === "online" ? 300 : 600, headers: { Accept: "application/json" } },
    );
    const record = asRecord(data);
    const count =
      metricId === "online"
        ? asNumber(record?.approximate_presence_count)
        : asNumber(record?.approximate_member_count);
    if (count === null) throw new ProviderError("invalid upstream response", 502);
    return {
      label: metricId === "online" ? "online" : "discord",
      value: formatCount(count),
      icon: "discord",
      cacheSeconds: metricId === "online" ? 300 : 600,
    };
  },
};

// ---------------------------------------------------------------------------
// Reddit
// ---------------------------------------------------------------------------

const redditMeta: ProviderMeta = {
  id: "reddit",
  name: "Reddit",
  category: "community",
  description: "Subreddit subscriber counts.",
  docsUrl: "https://www.reddit.com/dev/api/",
  metrics: [
    {
      id: "members",
      name: "Members",
      description: "Subreddit subscribers.",
      params: [{ name: "subreddit", description: "Subreddit name without r/.", example: "programming", required: true }],
      defaultLabel: "reddit",
      icon: "reddit",
      cacheSeconds: 900,
      example: ["programming"],
    },
  ],
};

export const redditProvider: Provider = {
  meta: redditMeta,
  metric: (id) => findMetric(redditMeta, id),
  async fetch(metricId, params): Promise<MetricResult> {
    if (!findMetric(redditMeta, metricId)) throw new ProviderParamError(`Unknown Reddit metric: ${metricId}`);
    const sub = (params.subreddit ?? "").trim().replace(/^\/?r\//i, "");
    if (!/^[A-Za-z0-9_]{2,32}$/.test(sub)) throw new ProviderParamError("invalid subreddit name");
    const data = await fetchJson<unknown>(`https://www.reddit.com/r/${encodeURIComponent(sub)}/about.json`, {
      ttlSeconds: 900,
      headers: { Accept: "application/json" },
    });
    const subscribers = asNumber(asRecord(asRecord(data)?.data)?.subscribers);
    if (subscribers === null) throw new ProviderError("invalid upstream response", 502);
    return { label: "reddit", value: formatCount(subscribers), icon: "reddit", cacheSeconds: 900 };
  },
};

// ---------------------------------------------------------------------------
// YouTube (API key required)
// ---------------------------------------------------------------------------

const youtubeMeta: ProviderMeta = {
  id: "youtube",
  name: "YouTube",
  category: "community",
  description: "Channel subscriber counts. Requires a YouTube Data API key.",
  docsUrl: "https://developers.google.com/youtube/v3/docs/channels",
  authEnv: ["YOUTUBE_API_KEY"],
  requiresAuth: true,
  metrics: [
    {
      id: "subscribers",
      name: "Subscribers",
      description: "Public subscriber count.",
      params: [{ name: "channel", description: "Channel id (UC...).", example: "UC_x5XG1OV2P6uZZ5FSM9Ttw", required: true }],
      defaultLabel: "subscribers",
      icon: "youtube",
      cacheSeconds: 1800,
      example: ["UC_x5XG1OV2P6uZZ5FSM9Ttw"],
    },
  ],
};

export const youtubeProvider: Provider = {
  meta: youtubeMeta,
  metric: (id) => findMetric(youtubeMeta, id),
  async fetch(metricId, params): Promise<MetricResult> {
    if (!findMetric(youtubeMeta, metricId)) throw new ProviderParamError(`Unknown YouTube metric: ${metricId}`);
    const key = envValue("YOUTUBE_API_KEY");
    if (!key) throw new ProviderError("YouTube is not configured", 503);
    const channel = (params.channel ?? "").trim();
    if (!/^[A-Za-z0-9_-]{6,64}$/.test(channel)) throw new ProviderParamError("invalid YouTube channel id");
    const url =
      `https://www.googleapis.com/youtube/v3/channels?part=statistics&id=${encodeURIComponent(channel)}` +
      `&key=${encodeURIComponent(key)}`;
    // Explicit cache key keeps the API key out of cache storage.
    const data = await fetchJson<unknown>(url, { key: `youtube:${channel}`, ttlSeconds: 1800 });
    const items = asRecord(data)?.items;
    const first = Array.isArray(items) ? asRecord(items[0]) : null;
    const subscribers = asNumber(asRecord(first?.statistics)?.subscriberCount);
    if (subscribers === null) throw new ProviderError("subscribers hidden or not found", 404);
    return { label: "subscribers", value: formatCount(subscribers), icon: "youtube", cacheSeconds: 1800 };
  },
};

// ---------------------------------------------------------------------------
// Twitch (client credentials required)
// ---------------------------------------------------------------------------

const twitchMeta: ProviderMeta = {
  id: "twitch",
  name: "Twitch",
  category: "community",
  description: "Channel follower counts. Requires Twitch application credentials.",
  docsUrl: "https://dev.twitch.tv/docs/api/reference/#get-channel-followers",
  authEnv: ["TWITCH_CLIENT_ID", "TWITCH_CLIENT_SECRET"],
  requiresAuth: true,
  metrics: [
    {
      id: "followers",
      name: "Followers",
      description: "Total channel followers.",
      params: [{ name: "channel", description: "Twitch channel login name.", example: "twitch", required: true }],
      defaultLabel: "twitch",
      icon: "twitch",
      cacheSeconds: 900,
      example: ["twitch"],
    },
  ],
};

async function twitchToken(clientId: string, secret: string): Promise<string> {
  const cached = await rawGet("oauth:twitch");
  if (cached) return cached;
  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: secret,
    grant_type: "client_credentials",
  });
  let response: Response;
  try {
    response = await fetch("https://id.twitch.tv/oauth2/token", {
      method: "POST",
      body,
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      signal: AbortSignal.timeout(6000),
      cache: "no-store",
    });
  } catch {
    throw new ProviderError("twitch auth failed", 502);
  }
  if (!response.ok) throw new ProviderError("twitch auth failed", 502);
  const data = asRecord(await response.json().catch(() => null));
  const token = asString(data?.access_token);
  if (!token) throw new ProviderError("twitch auth failed", 502);
  await rawSet("oauth:twitch", token, 43200);
  return token;
}

export const twitchProvider: Provider = {
  meta: twitchMeta,
  metric: (id) => findMetric(twitchMeta, id),
  async fetch(metricId, params): Promise<MetricResult> {
    if (!findMetric(twitchMeta, metricId)) throw new ProviderParamError(`Unknown Twitch metric: ${metricId}`);
    const clientId = envValue("TWITCH_CLIENT_ID");
    const secret = envValue("TWITCH_CLIENT_SECRET");
    if (!clientId || !secret) throw new ProviderError("Twitch is not configured", 503);
    const channel = (params.channel ?? "").trim().toLowerCase();
    if (!/^[a-z0-9_]{3,32}$/.test(channel)) throw new ProviderParamError("invalid Twitch channel name");

    const token = await twitchToken(clientId, secret);
    const authHeaders = { "Client-Id": clientId, Authorization: `Bearer ${token}` };

    const users = await fetchJson<unknown>(
      `https://api.twitch.tv/helix/users?login=${encodeURIComponent(channel)}`,
      { key: `twitch:user:${channel}`, ttlSeconds: 3600, headers: authHeaders },
    );
    const userList = asRecord(users)?.data;
    const user = Array.isArray(userList) ? asRecord(userList[0]) : null;
    const id = asString(user?.id);
    if (!id) throw new ProviderError("not found", 404);

    const followers = await fetchJson<unknown>(
      `https://api.twitch.tv/helix/channels/followers?broadcaster_id=${encodeURIComponent(id)}`,
      { key: `twitch:followers:${id}`, ttlSeconds: 900, headers: authHeaders },
    );
    const total = asNumber(asRecord(followers)?.total);
    if (total === null) throw new ProviderError("invalid upstream response", 502);
    return { label: "twitch", value: formatCount(total), icon: "twitch", cacheSeconds: 900 };
  },
};

// ---------------------------------------------------------------------------
// Telegram (bot token required)
// ---------------------------------------------------------------------------

const telegramMeta: ProviderMeta = {
  id: "telegram",
  name: "Telegram",
  category: "community",
  description: "Channel or group member counts. Requires a Telegram bot token.",
  docsUrl: "https://core.telegram.org/bots/api#getchatmembercount",
  authEnv: ["TELEGRAM_BOT_TOKEN"],
  requiresAuth: true,
  metrics: [
    {
      id: "members",
      name: "Members",
      description: "Member count for a public channel or group.",
      params: [{ name: "channel", description: "Public @username (with or without @).", example: "telegram", required: true }],
      defaultLabel: "telegram",
      icon: "telegram",
      cacheSeconds: 900,
      example: ["telegram"],
    },
  ],
};

export const telegramProvider: Provider = {
  meta: telegramMeta,
  metric: (id) => findMetric(telegramMeta, id),
  async fetch(metricId, params): Promise<MetricResult> {
    if (!findMetric(telegramMeta, metricId)) throw new ProviderParamError(`Unknown Telegram metric: ${metricId}`);
    const token = envValue("TELEGRAM_BOT_TOKEN");
    if (!token) throw new ProviderError("Telegram is not configured", 503);
    const channel = (params.channel ?? "").trim().replace(/^@/, "");
    if (!/^[A-Za-z0-9_]{4,64}$/.test(channel)) throw new ProviderParamError("invalid Telegram channel name");
    const data = await fetchJson<unknown>(
      `https://api.telegram.org/bot${token}/getChatMemberCount?chat_id=${encodeURIComponent(`@${channel}`)}`,
      { key: `telegram:${channel}`, ttlSeconds: 900 },
    );
    const record = asRecord(data);
    const count = asNumber(record?.result);
    if (!record?.ok || count === null) throw new ProviderError("not found or bot is not a member", 404);
    return { label: "telegram", value: formatCount(count), icon: "telegram", cacheSeconds: 900 };
  },
};

// ---------------------------------------------------------------------------
// Mastodon (public API on any instance)
// ---------------------------------------------------------------------------

const HOST_RE = /^[a-z0-9](?:[a-z0-9.-]{0,251}[a-z0-9])?\.[a-z]{2,}$/i;

const mastodonMeta: ProviderMeta = {
  id: "mastodon",
  name: "Mastodon",
  category: "community",
  description: "Follower counts from any public Mastodon instance.",
  docsUrl: "https://docs.joinmastodon.org/methods/accounts/",
  metrics: [
    {
      id: "followers",
      name: "Followers",
      description: "Account follower count.",
      params: [
        { name: "instance", description: "Instance hostname.", example: "mastodon.social", required: true },
        { name: "account", description: "Account handle without @.", example: "Gargron", required: true },
      ],
      defaultLabel: "mastodon",
      icon: "mastodon",
      cacheSeconds: 1800,
      example: ["mastodon.social", "Gargron"],
    },
  ],
};

export const mastodonProvider: Provider = {
  meta: mastodonMeta,
  metric: (id) => findMetric(mastodonMeta, id),
  async fetch(metricId, params): Promise<MetricResult> {
    if (!findMetric(mastodonMeta, metricId)) throw new ProviderParamError(`Unknown Mastodon metric: ${metricId}`);
    const instance = (params.instance ?? "").trim().toLowerCase();
    const account = (params.account ?? "").trim().replace(/^@/, "");
    if (!HOST_RE.test(instance)) throw new ProviderParamError("invalid Mastodon instance hostname");
    if (!/^[A-Za-z0-9_.-]{1,64}$/.test(account)) throw new ProviderParamError("invalid Mastodon account name");

    try {
      await assertPublicUrl(`https://${instance}`);
    } catch (error) {
      if (error instanceof SsrfError) throw new ProviderParamError(error.message);
      throw error;
    }

    const lookup = await fetchGuardedJson<unknown>(
      `https://${instance}/api/v1/accounts/lookup?acct=${encodeURIComponent(account)}`,
      { ttlSeconds: 1800 },
    );
    const id = asString(asRecord(lookup)?.id);
    if (!id) throw new ProviderError("invalid upstream response", 502);
    const profile = await fetchGuardedJson<unknown>(
      `https://${instance}/api/v1/accounts/${encodeURIComponent(id)}`,
      { ttlSeconds: 1800 },
    );
    const followers = asNumber(asRecord(profile)?.followers_count);
    if (followers === null) throw new ProviderError("invalid upstream response", 502);
    return { label: "mastodon", value: formatCount(followers), icon: "mastodon", cacheSeconds: 1800 };
  },
};

export const communityProviders: Provider[] = [
  discordProvider,
  redditProvider,
  youtubeProvider,
  twitchProvider,
  telegramProvider,
  mastodonProvider,
];
