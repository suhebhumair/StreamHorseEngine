const path = require('path');
const dotenvPath = path.resolve(__dirname, '../../.env');
require('dotenv').config({ path: dotenvPath });
const db = require('../db');

/**
 * Formats standard HTML article into WordPress Gutenberg Block format
 * Injects configurable ad snippets after Paragraph 2 and Paragraph 5,
 * and converts YouTube embeds into core/embed Gutenberg blocks.
 */
function formatContentToGutenberg(htmlContent) {
  if (!htmlContent || typeof htmlContent !== 'string') return '';

  const ad1 = process.env.WP_AD_SNIPPET_1 || '<!-- wp:shortcode -->\n[streamhorse_ad_slot_1]\n<!-- /wp:shortcode -->';
  const ad2 = process.env.WP_AD_SNIPPET_2 || '<!-- wp:shortcode -->\n[streamhorse_ad_slot_2]\n<!-- /wp:shortcode -->';

  // Convert raw iframe YouTube embeds into responsive Gutenberg embed blocks
  let formatted = htmlContent.replace(
    /<div class="video-container"[^>]*>\s*<iframe[^>]+src="https:\/\/www\.youtube\.com\/embed\/([a-zA-Z0-9_-]+)"[^>]*><\/iframe>\s*<\/div>/gi,
    (match, videoId) => {
      const watchUrl = `https://www.youtube.com/watch?v=${videoId}`;
      return `
<!-- wp:embed {"url":"${watchUrl}","type":"video","providerNameSlug":"youtube","responsive":true,"className":"wp-embed-aspect-16-9 wp-has-aspect-ratio"} -->
<figure class="wp-block-embed is-type-video is-provider-youtube wp-block-embed-youtube wp-embed-aspect-16-9 wp-has-aspect-ratio"><div class="wp-block-embed__wrapper">
${watchUrl}
</div></figure>
<!-- /wp:embed -->
`;
    }
  );

  // Split content by paragraphs/sections to inject ad snippets after P2 and P5
  const pTags = formatted.split(/(<\/p>|<\/section>)/gi);
  let pCount = 0;
  const outputParts = [];

  for (let i = 0; i < pTags.length; i++) {
    const chunk = pTags[i];
    outputParts.push(chunk);

    if (chunk.toLowerCase() === '</p>') {
      pCount++;
      if (pCount === 2) {
        outputParts.push('\n' + ad1 + '\n');
      } else if (pCount === 5) {
        outputParts.push('\n' + ad2 + '\n');
      }
    }
  }

  return outputParts.join('');
}

/**
 * Checks if WordPress credentials are fully configured in .env
 */
function getWpConfig() {
  const siteUrl = process.env.WP_SITE_URL ? process.env.WP_SITE_URL.replace(/\/+$/, '') : null;
  const username = process.env.WP_USERNAME;
  const appPassword = process.env.WP_APP_PASSWORD;

  const isConfigured = Boolean(siteUrl && username && appPassword);
  return { siteUrl, username, appPassword, isConfigured };
}

/**
 * Uploads an image thumbnail to WordPress media library via REST API
 */
async function uploadMediaToWordPress(imageUrl, title, config) {
  if (!config.isConfigured || !imageUrl) return null;

  try {
    const imgRes = await fetch(imageUrl);
    if (!imgRes.ok) return null;
    const arrayBuffer = await imgRes.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const filename = `${title.toLowerCase().replace(/[^a-z0-9]/g, '-').slice(0, 30)}-thumb.jpg`;
    const authHeader = 'Basic ' + Buffer.from(`${config.username}:${config.appPassword}`).toString('base64');

    const res = await fetch(`${config.siteUrl}/wp-json/wp/v2/media`, {
      method: 'POST',
      headers: {
        'Authorization': authHeader,
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Content-Type': 'image/jpeg'
      },
      body: buffer
    });

    if (res.ok) {
      const data = await res.json();
      return data.id;
    }
  } catch (err) {
    console.warn('[wpPublisher] Media upload warning:', err.message);
  }
  return null;
}

/**
 * Publishes or drafts a blog post to WordPress REST API
 */
async function publishToWordPress({ title, htmlContent, status = 'draft', thumbnailUrl = null }) {
  const config = getWpConfig();

  if (!config.isConfigured) {
    return {
      success: false,
      setupRequired: true,
      message: 'WordPress REST API is not configured in backend/.env. Please set WP_SITE_URL, WP_USERNAME, and WP_APP_PASSWORD.'
    };
  }

  const gutenbergContent = formatContentToGutenberg(htmlContent);
  const authHeader = 'Basic ' + Buffer.from(`${config.username}:${config.appPassword}`).toString('base64');

  let featuredMediaId = null;
  if (thumbnailUrl) {
    featuredMediaId = await uploadMediaToWordPress(thumbnailUrl, title, config);
  }

  const payload = {
    title,
    content: gutenbergContent,
    status: status === 'publish' ? 'publish' : 'draft',
    categories: []
  };

  if (featuredMediaId) {
    payload.featured_media = featuredMediaId;
  }

  try {
    const res = await fetch(`${config.siteUrl}/wp-json/wp/v2/posts`, {
      method: 'POST',
      headers: {
        'Authorization': authHeader,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });

    const data = await res.json();

    if (!res.ok) {
      return {
        success: false,
        error: data.message || `WordPress API error (status ${res.status})`
      };
    }

    return {
      success: true,
      postId: data.id,
      postUrl: data.link,
      status: data.status,
      message: status === 'publish' ? 'Published live to WordPress!' : 'Sent to WordPress as Draft!'
    };
  } catch (err) {
    return {
      success: false,
      error: `Network error connecting to WordPress: ${err.message}`
    };
  }
}

/**
 * Convenience helper to publish a saved blog from the SQLite database
 */
async function publishBlogById(blogId, status = 'draft') {
  const blog = db.prepare('SELECT * FROM generated_blogs WHERE id = ?').get(blogId);
  if (!blog) {
    return { success: false, error: `Blog with ID ${blogId} not found.` };
  }

  // Find a representative thumbnail from the winning videos in youtube_buckets
  let thumbUrl = null;
  try {
    const bucket = db.prepare(`
      SELECT thumbnail_url FROM youtube_buckets 
      WHERE (world_name = ? OR ? IS NULL) AND status IN ('starred_for_week', 'displayed') 
      LIMIT 1
    `).get(blog.world_name, blog.world_name);
    if (bucket && bucket.thumbnail_url) thumbUrl = bucket.thumbnail_url;
  } catch {}

  return await publishToWordPress({
    title: blog.title,
    htmlContent: blog.html_content,
    status,
    thumbnailUrl: thumbUrl
  });
}

module.exports = {
  formatContentToGutenberg,
  getWpConfig,
  publishToWordPress,
  publishBlogById
};
