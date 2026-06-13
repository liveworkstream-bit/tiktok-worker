const TIKTOK_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9',
  'Accept-Encoding': 'gzip, deflate, br',
  'Upgrade-Insecure-Requests': '1',
  'Sec-Fetch-Dest': 'document',
  'Sec-Fetch-Mode': 'navigate',
  'Sec-Fetch-Site': 'none',
};

function extractData(html, username) {
  const universalMatch = html.match(/<script[^>]*id="__UNIVERSAL_DATA_FOR_REHYDRATION__"[^>]*>([\s\S]*?)<\/script>/);
  if (universalMatch) {
    try {
      const json = JSON.parse(universalMatch[1]);
      const scope = json?.['__DEFAULT_SCOPE__'] || {};
      const userDetail = scope?.['webapp.user-detail']?.userInfo || {};
      const u = userDetail?.user || {};
      const s = userDetail?.stats || {};
      if (u?.uniqueId) {
        const videoList = scope?.['webapp.video-list']?.itemList || [];
        const videos = videoList.slice(0, 10).map(item => ({
          id: item.id,
          webUrl: `https://www.tiktok.com/@${u.uniqueId}/video/${item.id}`,
          description: item.desc || '',
          cover: item.video?.cover || '',
          views: item.stats?.playCount || 0,
          likes: item.stats?.diggCount || 0,
          comments: item.stats?.commentCount || 0,
          shares: item.stats?.shareCount || 0,
          duration: item.video?.duration || 0,
          createTime: item.createTime ? new Date(item.createTime * 1000).toISOString() : null,
        }));
        return {
          username: u.uniqueId,
          nickname: u.nickname || '',
          bio: u.signature || '',
          verified: u.verified || false,
          avatar: u.avatarLarger || '',
          followers: s.followerCount || 0,
          following: s.followingCount || 0,
          totalLikes: s.heartCount || 0,
          totalVideos: s.videoCount || 0,
          profileUrl: `https://www.tiktok.com/@${u.uniqueId}`,
          videos,
          totalVideosFound: videos.length,
        };
      }
    } catch (e) {}
  }

  const sigiMatch = html.match(/<script[^>]*id="SIGI_STATE"[^>]*>([\s\S]*?)<\/script>/);
  if (sigiMatch) {
    try {
      const json = JSON.parse(sigiMatch[1]);
      const users = json?.UserModule?.users || {};
      const stats = json?.UserModule?.stats || {};
      const itemModule = json?.ItemModule || {};
      const key = Object.keys(users)[0];
      const u = users[key] || {};
      const s = stats[key] || {};
      if (u?.uniqueId) {
        const videos = Object.values(itemModule).slice(0, 10).map(item => ({
          id: item.id,
          webUrl: `https://www.tiktok.com/@${u.uniqueId}/video/${item.id}`,
          description: item.desc || '',
          views: item.stats?.playCount || 0,
          likes: item.stats?.diggCount || 0,
          comments: item.stats?.commentCount || 0,
          shares: item.stats?.shareCount || 0,
          createTime: item.createTime ? new Date(item.createTime * 1000).toISOString() : null,
        }));
        return {
          username: u.uniqueId,
          nickname: u.nickname || '',
          bio: u.signature || '',
          verified: u.verified || false,
          avatar: u.avatarLarger || '',
          followers: s.followerCount || 0,
          following: s.followingCount || 0,
          totalLikes: s.heartCount || 0,
          totalVideos: s.videoCount || 0,
          profileUrl: `https://www.tiktok.com/@${u.uniqueId}`,
          videos,
          totalVideosFound: videos.length,
        };
      }
    } catch (e) {}
  }

  const get = (pattern) => { const m = html.match(pattern); return m ? m[1] : null; };
  const followers = get(/"followerCount":(\d+)/);
  const nickname = get(/"nickname":"([^"]+)"/);
  if (followers || nickname) {
    return {
      username,
      nickname: nickname || username,
      bio: get(/"signature":"([^"]*)"/) || '',
      verified: html.includes('"verified":true'),
      avatar: get(/"avatarLarger":"([^"]+)"/)?.replace(/\\u002F/g, '/') || '',
      followers: parseInt(followers || 0),
      following: parseInt(get(/"followingCount":(\d+)/) || 0),
      totalLikes: parseInt(get(/"heartCount":(\d+)/) || 0),
      totalVideos: parseInt(get(/"videoCount":(\d+)/) || 0),
      profileUrl: `https://www.tiktok.com/@${username}`,
      videos: [],
      totalVideosFound: 0,
    };
  }
  return null;
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const corsHeaders = {
      'Access-Control-Allow-Origin': '*',
      'Content-Type': 'application/json',
    };

    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders });
    }

    const userMatch = url.pathname.match(/^\/user\/([^/]+)$/);
    if (!userMatch) {
      return new Response(JSON.stringify({ status: 'running', usage: '/user/:username' }), { headers: corsHeaders });
    }

    const username = userMatch[1].replace('@', '');

    try {
      const tikRes = await fetch(`https://www.tiktok.com/@${username}`, {
        headers: TIKTOK_HEADERS,
        redirect: 'follow',
      });

      const html = await tikRes.text();

      if (html.includes('SlardarWAF') || html.includes('Please wait') || html.length < 5000) {
        const apiRes = await fetch(
          `https://www.tiktok.com/api/user/detail/?uniqueId=${username}&aid=1988&app_language=en&device_platform=web_pc`,
          { headers: { ...TIKTOK_HEADERS, 'Referer': `https://www.tiktok.com/@${username}` } }
        );
        const apiData = await apiRes.json();
        if (apiData?.userInfo?.user) {
          const u = apiData.userInfo.user;
          const s = apiData.userInfo.stats || {};
          return new Response(JSON.stringify({
            success: true,
            source: 'tiktok_internal_api',
            data: {
              username: u.uniqueId,
              nickname: u.nickname || '',
              bio: u.signature || '',
              verified: u.verified || false,
              avatar: u.avatarLarger || '',
              followers: s.followerCount || 0,
              following: s.followingCount || 0,
              totalLikes: s.heartCount || 0,
              totalVideos: s.videoCount || 0,
              profileUrl: `https://www.tiktok.com/@${u.uniqueId}`,
              videos: [],
              totalVideosFound: 0,
            }
          }), { headers: corsHeaders });
        }
        return new Response(JSON.stringify({
          success: false,
          error: 'TikTok WAF active hai',
          htmlLength: html.length,
        }), { status: 503, headers: corsHeaders });
      }

      const data = extractData(html, username);
      if (!data) {
        return new Response(JSON.stringify({
          success: false,
          error: 'Data parse nahi hua',
          htmlLength: html.length,
        }), { status: 500, headers: corsHeaders });
      }

      return new Response(JSON.stringify({ success: true, source: 'html_parse', data }), { headers: corsHeaders });

    } catch (err) {
      return new Response(JSON.stringify({ success: false, error: err.message }), { status: 500, headers: corsHeaders });
    }
  }
};
