import React, { useState, useEffect, useMemo } from 'react';
import {
  PenTool,
  Sparkles,
  Loader2,
  X,
  AlertTriangle,
  Star,
  Globe,
  Mic,
  BarChart3,
  Copy,
  ClipboardCopy,
  Check,
  FileText,
  Link2,
  Upload,
  Send,
  Download,
  Palette,
  File,
  User,
  Tv,
  Video,
  Film,
  Lightbulb,
  Megaphone,
  Clock,
  ShieldCheck,
  CheckCircle2
} from 'lucide-react';
import { WORLD_ORDER } from '../statusLabels';

const WORLDS = WORLD_ORDER;

function decodeHtmlEntities(str) {
  if (!str || typeof str !== 'string') return '';
  return str
    .replace(/&quot;/g, '"')
    .replace(/&#0*39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function escapeHtmlAttr(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Parses article HTML (Top 10 Refresh or 10 World Blogs) into structured editorial items.
 */
function parseBlogContent(html) {
  if (!html) return { lead: '', items: [], footerHtml: '' };

  // 1. Lead paragraph
  const leadMatch = html.match(/<p class="streamhorse-lead"[^>]*>([\s\S]*?)<\/p>/i);
  const lead = leadMatch ? leadMatch[1].trim() : '';

  // 2. Entries
  const rawSections = html.split(/<section class="streamhorse-video-entry"[^>]*>/i).slice(1);
  const items = rawSections.map((sec, idx) => {
    // Heading
    const headingMatch = sec.match(/<h[23][^>]*>([\s\S]*?)<\/h[23]>/i);
    const headingRaw = decodeHtmlEntities(headingMatch ? headingMatch[1].trim() : '');

    // Title & World
    let worldName = '';
    let videoTitle = '';
    const channelMatch = headingRaw.match(/(?:World:\s*|Channel:\s*|\d+\.\s*|Spotlight:\s*)*([A-Za-z]+)(?:\s+Channel)?\s*[—-]\s*["“]?([^"”]+)["”]?/i);
    if (channelMatch && WORLDS.includes(channelMatch[1].trim())) {
      worldName = channelMatch[1].trim();
      videoTitle = channelMatch[2].trim();
    } else {
      const worldMatch = headingRaw.match(/World:\s*([A-Za-z]+)\s*[—-]\s*["“]?([^"”]+)["”]?/i);
      if (worldMatch) {
        worldName = worldMatch[1].trim();
        videoTitle = worldMatch[2].trim();
      } else {
        const byMatch = headingRaw.match(/^(?:\d+\.\s*|Spotlight:\s*)?["“]?([^"”]+)["”]?\s+by\s+(.+)$/i);
        if (byMatch) {
          videoTitle = byMatch[1].trim();
        } else {
          videoTitle = headingRaw.replace(/^(?:\d+\.\s*|Spotlight:\s*)/, '').replace(/^["“]|["”]$/g, '').trim();
        }
      }
    }

    // Embed URL & Video ID
    const iframeMatch = sec.match(/<iframe[^>]+src="([^">]+)"/i);
    const embedUrl = iframeMatch ? iframeMatch[1] : '';
    let videoId = '';
    if (embedUrl.includes('/embed/')) {
      videoId = embedUrl.split('/embed/')[1].split(/[?&]/)[0];
    }

    // Watch URL
    const watchMatch = sec.match(/href="(https:\/\/www\.youtube\.com\/watch\?v=[^"]+)"/i);
    const watchUrl = watchMatch ? watchMatch[1] : (videoId ? `https://www.youtube.com/watch?v=${videoId}` : '');
    if (!videoId && watchUrl.includes('v=')) {
      videoId = watchUrl.split('v=')[1].split('&')[0];
    }

    // Channel Name & URL
    let channelName = '';
    let channelUrl = '';
    const channelAnchorMatch = sec.match(/<strong>Channel:<\/strong>\s*<a href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/i) ||
                               sec.match(/Visit\s+<a href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/i) ||
                               sec.match(/<a href="([^"]*)"[^>]*>(?:Visit\s+)?([^<]+?)(?:\s+on YouTube)?\s*&rarr;<\/a>/i);
    if (channelAnchorMatch) {
      channelUrl = channelAnchorMatch[1];
      channelName = channelAnchorMatch[2].replace(/^Visit\s+/, '').replace(/\s+on YouTube$/, '').trim();
    } else {
      const byMatch = headingRaw.match(/by\s+([^<]+)$/i);
      if (byMatch) channelName = byMatch[1].trim();
    }

    // Source Type
    let sourceType = '';
    if (sec.includes('StreamHorse Trusted Network')) sourceType = 'StreamHorse Trusted Network';
    else if (sec.includes('Global Discovery')) sourceType = 'Global Discovery';

    // Overview / Description
    let description = '';
    const descMatch = sec.match(/<strong>(?:Overview|YouTube Summary):<\/strong>\s*([\s\S]*?)<\/p>/i);
    if (descMatch) {
      description = decodeHtmlEntities(descMatch[1].replace(/<[^>]+>/g, '').trim());
    }

    // Observation / Insight
    let observation = '';
    const obsMatch = sec.match(/<strong>(?:The StreamHorse Observation|StreamHorse Insight):<\/strong>\s*(?:&ldquo;|")?([\s\S]*?)(?:&rdquo;|")?\s*<\/(?:blockquote|p)>/i);
    if (obsMatch) {
      observation = decodeHtmlEntities(obsMatch[1].replace(/<[^>]+>/g, '').replace(/^[“"']+|[”"']+$/g, '').trim());
    }

    return {
      rank: idx + 1,
      videoTitle: decodeHtmlEntities(videoTitle || headingRaw),
      worldName,
      channelName: decodeHtmlEntities(channelName || 'Featured Creator'),
      channelUrl: channelUrl || (videoId ? `https://www.youtube.com/watch?v=${videoId}` : '#'),
      sourceType,
      videoId,
      embedUrl: embedUrl || (videoId ? `https://www.youtube.com/embed/${videoId}` : ''),
      watchUrl: watchUrl || (videoId ? `https://www.youtube.com/watch?v=${videoId}` : '#'),
      description,
      observation
    };
  });

  // Footer HTML
  const footerIdx = html.indexOf('<!-- Trending Stories on StreamHorseTV (Retention Footer) -->');
  const footerHtml = footerIdx !== -1 ? html.slice(footerIdx) : '';

  return { lead, items, footerHtml };
}

/**
 * Parses 5-Minute AI Countdown Show Script HTML into structured broadcast cue cards.
 */
function parseScriptContent(html) {
  if (!html) return [];
  const parts = html.split(/<h3>/i).slice(1);

  return parts.map(part => {
    const endIdx = part.indexOf('</h3>');
    const header = part.slice(0, endIdx).trim();
    const body = part.slice(endIdx + 5);

    const tcMatch = header.match(/\[([0-9:]+\s*-\s*[0-9:]+)\]/);
    const timecode = tcMatch ? tcMatch[1].trim() : '';
    const label = header.replace(/\[[0-9:]+\s*-\s*[0-9:]+\]\s*/, '').trim();

    let type = 'item';
    if (/SHOW OPEN/i.test(label)) type = 'open';
    else if (/SHOW OUTRO/i.test(label)) type = 'outro';

    let rank = '';
    let world = '';
    const rankedMatch = label.match(/#(\d+):\s*(?:WORLD OF\s*)?([A-Za-z]+)(?:\s+CHANNEL)?/i);
    if (rankedMatch) {
      rank = rankedMatch[1];
      world = rankedMatch[2];
    } else {
      const spotlightMatch = label.match(/(?:SPOTLIGHT|FEATURED):\s*(?:WORLD OF\s*)?([A-Za-z]+)(?:\s+CHANNEL)?/i);
      if (spotlightMatch) {
        rank = '';
        world = spotlightMatch[1];
      }
    }

    const paragraphs = Array.from(body.matchAll(/<p>([\s\S]*?)<\/p>/gi)).map(m => m[1].trim());
    const cues = [];

    paragraphs.forEach(p => {
      const cleanP = p.replace(/<[^>]+>/g, '').trim();

      if (/AI VISUAL|CAMERA RIDE/i.test(p)) {
        cues.push({
          type: 'visual',
          label: 'AI VISUAL PROMPT',
          content: cleanP.replace(/^[0-9.]*\s*\[.*?\]\s*\(?.*?\)?:\s*/i, '').replace(/^\[AI Visual:\s*"?|"?\]$/gi, '').trim()
        });
      } else if (/SHOW & CREATOR INTRO|INTRO/i.test(p) || (/HOST \(VO\)|LEWIS \(VO\)|ANCHOR/i.test(p) && !/OBSERVATION|CTA|CALL TO ACTION/i.test(p))) {
        cues.push({
          type: 'host',
          label: '[HOST] VOICEOVER',
          content: cleanP.replace(/^[0-9.]*\s*\[.*?\]\s*\(?.*?\)?:\s*/i, '').trim()
        });
      } else if (/CLIP MARKER|MANDATORY CREDIT|CLIP PLAY/i.test(p)) {
        const linkMatch = p.match(/href="([^"]+)"/i) || p.match(/(https:\/\/www\.youtube\.com\/watch\?v=[^\s\]]+)/i);
        cues.push({
          type: 'clip',
          label: 'ROLL CLIP & ON-SCREEN CREDIT',
          content: cleanP.replace(/^[0-9.]*\s*\[.*?\]\s*\(?.*?\)?:\s*/i, '').trim(),
          url: linkMatch ? linkMatch[1] : null
        });
      } else if (/OBSERVATION|INSIGHT/i.test(p)) {
        cues.push({
          type: 'observation',
          label: '[HOST] OBSERVATION',
          content: cleanP.replace(/^[0-9.]*\s*\[.*?\]\s*\(?.*?\)?:\s*/i, '').trim()
        });
      } else if (/CALL TO ACTION|CTA/i.test(p)) {
        cues.push({
          type: 'cta',
          label: 'CALL TO ACTION',
          content: cleanP.replace(/^[0-9.]*\s*\[.*?\]\s*\(?.*?\)?:\s*/i, '').trim()
        });
      } else {
        cues.push({
          type: 'general',
          label: 'CUE',
          content: cleanP
        });
      }
    });

    return { timecode, label, type, rank, world, cues };
  });
}

/**
 * Builds clean plain-text teleprompter format for podcast hosts and video editors.
 */
function buildTeleprompterText(cards, blog) {
  let out = `==================================================\n`;
  out += `STREAMHORSE WORLD 5-MINUTE BROADCAST SCRIPT\n`;
  if (blog?.week_batch) out += `Episode Batch: ${blog.week_batch}\n`;
  out += `Universe: StreamHorse World\n`;
  if (blog?.list_mode) out += `Structure: ${blog.list_mode === 'unranked' ? 'Unranked Spotlight' : 'Ranked Countdown (#10 to #1)'}\n`;
  out += `==================================================\n\n`;

  cards.forEach(card => {
    out += `[${card.timecode}] ${card.label}\n`;
    out += `--------------------------------------------------\n`;
    card.cues.forEach(cue => {
      out += `${cue.label}: ${cue.content}\n`;
      if (cue.url) out += `WATCH URL: ${cue.url}\n`;
    });
    out += `\n`;
  });

  return out;
}

/**
 * Sanitizes generated blog HTML into clean semantic markup (h2, h3, p, strong, ul, li, a)
 * and matching plain text for GoDaddy's visual blog editor (zero raw HTML wrappers/styles).
 */
function buildGoDaddyPayloads(blog) {
  const rawHtml = blog?.html_content || '';
  if (!rawHtml || typeof DOMParser === 'undefined') {
    const fallbackText = blog?.markdown_content || blog?.title || '';
    return { cleanHtml: `<p>${escapeHtmlAttr(fallbackText)}</p>`, plainText: fallbackText };
  }

  const doc = new DOMParser().parseFromString(rawHtml, 'text/html');
  doc.querySelectorAll('script, style, iframe, img, svg, noscript').forEach((el) => el.remove());

  const cleanParts = [];
  const plainParts = [];

  const serializeInline = (node) => {
    if (!node) return '';
    if (node.nodeType === Node.TEXT_NODE) {
      return node.textContent.replace(/\s+/g, ' ');
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return '';
    const tag = node.tagName.toLowerCase();
    const inner = Array.from(node.childNodes).map(serializeInline).join('');
    if (!inner.trim()) return '';
    if (tag === 'strong' || tag === 'b') return `<strong>${inner}</strong>`;
    if (tag === 'a') {
      const href = node.getAttribute('href');
      if (href && /^https?:\/\//i.test(href)) {
        return `<a href="${escapeHtmlAttr(href)}">${inner}</a>`;
      }
      return inner;
    }
    return inner;
  };

  const toPlainText = (node) => {
    if (!node) return '';
    if (node.nodeType === Node.TEXT_NODE) return node.textContent.replace(/\s+/g, ' ');
    if (node.nodeType !== Node.ELEMENT_NODE) return '';
    const tag = node.tagName.toLowerCase();
    const inner = Array.from(node.childNodes).map(toPlainText).join('').trim();
    if (!inner) return '';
    if (tag === 'a') {
      const href = node.getAttribute('href');
      return href && /^https?:\/\//i.test(href) ? `${inner} (${href})` : inner;
    }
    return inner;
  };

  // Extract header / lead
  const h1 = doc.querySelector('h1');
  if (h1 && h1.textContent.trim()) {
    const t = h1.textContent.trim();
    cleanParts.push(`<h2>${escapeHtmlAttr(t)}</h2>`);
    plainParts.push(t);
  }
  const meta = doc.querySelector('.streamhorse-meta');
  if (meta) {
    const html = serializeInline(meta).trim();
    const txt = toPlainText(meta);
    if (html) cleanParts.push(`<p>${html}</p>`);
    if (txt) plainParts.push(txt);
  }
  const lead = doc.querySelector('.streamhorse-lead');
  if (lead) {
    const html = serializeInline(lead).trim();
    const txt = toPlainText(lead);
    if (html) cleanParts.push(`<p>${html}</p>`);
    if (txt) plainParts.push(txt);
  }

  // Extract each video entry cleanly using h3, p, strong, ul, li, a
  const sections = doc.querySelectorAll('section.streamhorse-video-entry');
  if (sections.length > 0) {
    sections.forEach((sec) => {
      const heading = sec.querySelector('h2, h3');
      if (heading && heading.textContent.trim()) {
        const ht = heading.textContent.trim();
        cleanParts.push(`<h3>${escapeHtmlAttr(ht)}</h3>`);
        plainParts.push(`\n${ht}`);
      }
      const listItems = [];
      const plainItems = [];
      sec.querySelectorAll('p, blockquote').forEach((block) => {
        const inlineHtml = serializeInline(block).trim();
        const inlineTxt = toPlainText(block);
        if (!inlineHtml) return;
        if (block.tagName.toLowerCase() === 'p' && block.querySelector('a') && !/<strong>(Overview|Channel|StreamHorse Insight):/i.test(block.innerHTML)) {
          cleanParts.push(`<p>${inlineHtml}</p>`);
          plainParts.push(inlineTxt);
        } else {
          listItems.push(`<li>${inlineHtml}</li>`);
          plainItems.push(`- ${inlineTxt}`);
        }
      });
      if (listItems.length > 0) {
        cleanParts.push(`<ul>${listItems.join('')}</ul>`);
        plainParts.push(plainItems.join('\n'));
      }
    });
  } else {
    // Generic fallback walk preserving only h2, h3, p, strong, ul, li, a
    doc.body.querySelectorAll('h2, h3, p, ul, ol, blockquote').forEach((el) => {
      if (el.closest('.streamhorse-trending-stories')) return;
      const tag = el.tagName.toLowerCase();
      if (tag === 'h2' || tag === 'h3') {
        const ht = el.textContent.trim();
        if (ht) {
          cleanParts.push(`<${tag}>${escapeHtmlAttr(ht)}</${tag}>`);
          plainParts.push(ht);
        }
      } else if (tag === 'ul' || tag === 'ol') {
        const lis = Array.from(el.querySelectorAll('li'))
          .map((li) => serializeInline(li).trim())
          .filter(Boolean);
        if (lis.length) {
          cleanParts.push(`<ul>${lis.map((x) => `<li>${x}</li>`).join('')}</ul>`);
          plainParts.push(Array.from(el.querySelectorAll('li')).map((li) => `- ${toPlainText(li)}`).join('\n'));
        }
      } else {
        const inlineHtml = serializeInline(el).trim();
        const inlineTxt = toPlainText(el);
        if (inlineHtml) {
          cleanParts.push(`<p>${inlineHtml}</p>`);
          plainParts.push(inlineTxt);
        }
      }
    });
  }

  // Convert Trending Stories footer into clean h3 + ul/li links
  const footer = doc.querySelector('.streamhorse-trending-stories');
  if (footer) {
    cleanParts.push('<h3>Trending Stories Across StreamHorse World</h3>');
    plainParts.push('\nTrending Stories Across StreamHorse World');
    const footerItems = [];
    const footerPlain = [];
    footer.querySelectorAll('a[href]').forEach((a) => {
      const href = a.getAttribute('href');
      if (!href || href === 'https://streamhorse.tv') return;
      const h4 = a.querySelector('h4');
      const label = (h4 ? h4.textContent : a.textContent).replace(/\s+/g, ' ').trim();
      if (label) {
        footerItems.push(`<li><a href="${escapeHtmlAttr(href)}">${escapeHtmlAttr(label)}</a></li>`);
        footerPlain.push(`- ${label} (${href})`);
      }
    });
    if (footerItems.length > 0) {
      cleanParts.push(`<ul>${footerItems.join('')}</ul>`);
      plainParts.push(footerPlain.join('\n'));
    }
    cleanParts.push('<p><a href="https://streamhorse.tv">Watch More Free in StreamHorse World</a></p>');
    plainParts.push('Watch More Free in StreamHorse World (https://streamhorse.tv)');
  }

  return {
    cleanHtml: cleanParts.join('\n'),
    plainText: plainParts.join('\n\n')
  };
}

export default function BlogViewerModal({ isOpen, onClose, initialWeekBatch, initialGenerationMeta = null }) {
  const [blogs, setBlogs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedBlog, setSelectedBlog] = useState(null);
  const [loadingBlog, setLoadingBlog] = useState(false);
  const [activeType, setActiveType] = useState('top_10_refresh'); // 'top_10_refresh' | 'world_specific' | 'ai_show_script'
  const [selectedWorld, setSelectedWorld] = useState('Compete');
  const [listMode, setListMode] = useState('ranked'); // 'ranked' | 'unranked'
  const [viewFormat, setViewFormat] = useState('rendered'); // 'rendered' | 'html' | 'markdown'
  const [copiedFormat, setCopiedFormat] = useState(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationStep, setGenerationStep] = useState('');
  const [generationMeta, setGenerationMeta] = useState(initialGenerationMeta);
  const [statusMsg, setStatusMsg] = useState(null);
  const [isPublishingWp, setIsPublishingWp] = useState(null); // 'draft' | 'publish' | null
  const [showFooterEditor, setShowFooterEditor] = useState(false);
  const [customStories, setCustomStories] = useState([
    { world: 'Breed', title: 'Friesian Stallion Keuring & Royal Inspection In The Netherlands', url: 'https://www.youtube.com/c/FriesianHorses/videos' },
    { world: 'Purpose', title: 'From Starvation To Grand Prix: An OTTB Rescue Story', url: 'https://www.youtube.com/user/horsecharity/videos' },
    { world: 'Adventure', title: 'Galloping Across The Red Sea At Sunset On Arabians', url: 'https://www.youtube.com/@royalredsearides' }
  ]);

  const fetchBlogList = async () => {
    setLoading(true);
    try {
      const q = initialWeekBatch ? `?week_batch=${encodeURIComponent(initialWeekBatch)}` : '';
      const res = await fetch(`/api/blogs${q}`);
      const data = await res.json();
      if (data.status === 'success') {
        setBlogs(data.blogs || []);
      }
    } catch (err) {
      console.error('Failed to load blogs:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchBlogList();
      setCopiedFormat(null);
      setStatusMsg(null);
      if (initialGenerationMeta) {
        setGenerationMeta(initialGenerationMeta);
      }
    }
  }, [isOpen, initialWeekBatch, initialGenerationMeta]);

  // When blogs list or filter changes, find and fetch full selected blog
  useEffect(() => {
    if (!blogs || blogs.length === 0) {
      setSelectedBlog(null);
      return;
    }

    let target = null;
    if (activeType === 'top_10_refresh') {
      target = blogs.find(b => b.blog_type === 'top_10_refresh');
    } else if (activeType === 'ai_show_script') {
      target = blogs.find(b => b.blog_type === 'ai_show_script');
    } else if (activeType === 'world_specific') {
      target = blogs.find(b => b.blog_type === 'world_specific' && b.world_name === selectedWorld);
    }

    if (target) {
      fetchBlogDetail(target.id);
    } else {
      setSelectedBlog(null);
    }
  }, [blogs, activeType, selectedWorld]);

  const fetchBlogDetail = async (id) => {
    setLoadingBlog(true);
    try {
      const res = await fetch(`/api/blogs/${id}`);
      const data = await res.json();
      if (data.status === 'success') {
        setSelectedBlog(data.blog);
        if (data.blog?.list_mode) {
          setListMode(data.blog.list_mode);
        }
      }
    } catch (err) {
      console.error('Failed to fetch blog details:', err);
    } finally {
      setLoadingBlog(false);
    }
  };

  const handlePublishToWordPress = async (status = 'draft') => {
    if (!selectedBlog?.id) return;
    setIsPublishingWp(status);
    setStatusMsg(`Sending "${selectedBlog.title}" to WordPress as ${status}...`);
    try {
      const res = await fetch(`/api/blogs/${selectedBlog.id}/publish-wp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status })
      });
      const data = await res.json();
      if (data.setupRequired) {
        alert(`WordPress Setup Required:\n\n${data.message}\n\nPlease configure WP_SITE_URL, WP_USERNAME, and WP_APP_PASSWORD in backend/.env.`);
        setStatusMsg('WordPress setup required in backend/.env');
      } else if (data.success) {
        setStatusMsg(`${data.message} ${data.postUrl ? `View post: ${data.postUrl}` : ''}`);
        if (data.postUrl) {
          window.open(data.postUrl, '_blank');
        }
      } else {
        alert(`WordPress Publish Error: ${data.error || 'Unknown error'}`);
        setStatusMsg(`WordPress Publish Error: ${data.error || 'Unknown error'}`);
      }
    } catch (err) {
      alert(`WordPress error: ${err.message}`);
      setStatusMsg(`WordPress error: ${err.message}`);
    } finally {
      setIsPublishingWp(null);
    }
  };

  const handleCopy = async (text, format) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedFormat(format);
      setTimeout(() => setCopiedFormat(null), 3000);
    } catch (err) {
      alert('Failed to copy to clipboard: ' + err.message);
    }
  };

  const handleCopyForGoDaddy = async () => {
    if (!selectedBlog) return;
    const { cleanHtml, plainText } = buildGoDaddyPayloads(selectedBlog);
    try {
      if (
        navigator.clipboard &&
        typeof window.ClipboardItem !== 'undefined' &&
        typeof navigator.clipboard.write === 'function'
      ) {
        const htmlBlob = new Blob([cleanHtml], { type: 'text/html' });
        const plainBlob = new Blob([plainText], { type: 'text/plain' });
        await navigator.clipboard.write([
          new window.ClipboardItem({
            'text/html': htmlBlob,
            'text/plain': plainBlob
          })
        ]);
      } else if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(plainText);
      } else {
        throw new Error('Clipboard API unavailable');
      }
      setCopiedFormat('godaddy');
      setTimeout(() => setCopiedFormat(null), 2000);
    } catch {
      // Safe rich-text fallback via temporary contenteditable element
      try {
        const container = document.createElement('div');
        container.contentEditable = 'true';
        container.style.position = 'fixed';
        container.style.left = '-9999px';
        container.innerHTML = cleanHtml;
        document.body.appendChild(container);
        const range = document.createRange();
        range.selectNodeContents(container);
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
        document.execCommand('copy');
        sel.removeAllRanges();
        document.body.removeChild(container);
        setCopiedFormat('godaddy');
        setTimeout(() => setCopiedFormat(null), 2000);
      } catch (err) {
        alert('Failed to copy formatted post for GoDaddy: ' + err.message);
      }
    }
  };

  const handleDownload = (content, filename, mimeType) => {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const applyCustomTrendingStories = async () => {
    if (!selectedBlog) return;

    const cardsHtml = customStories.map(s => `
    <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 10px; overflow: hidden; box-shadow: 0 1px 3px rgba(0,0,0,0.05); display: flex; flex-direction: column;">
      <a href="${escapeHtmlAttr(s.url)}" target="_blank" rel="noopener" style="text-decoration: none; color: inherit; display: block;">
        <div style="height: 120px; overflow: hidden; background: #0f172a; position: relative;">
          <img src="https://images.unsplash.com/photo-1553284965-83fd3e82fa5a?auto=format&fit=crop&w=800&q=80" alt="${escapeHtmlAttr(s.title)}" style="width: 100%; height: 100%; object-fit: cover; display: block;" />
          <span style="position: absolute; top: 8px; left: 8px; background: #4f46e5; color: #ffffff; font-size: 10px; font-weight: 800; padding: 3px 8px; border-radius: 4px; text-transform: uppercase; letter-spacing: 0.05em;">${escapeHtmlAttr(s.world)}</span>
        </div>
        <div style="padding: 12px; flex: 1; display: flex; flex-direction: column; justify-content: space-between;">
          <h4 style="margin: 0 0 6px; font-size: 13px; font-weight: 700; line-height: 1.4; color: #1e293b;">${escapeHtmlAttr(s.title)}</h4>
          <span style="font-size: 11px; font-weight: 600; color: #4f46e5;">Explore Story &rarr;</span>
        </div>
      </a>
    </div>`).join('\n');

    const customFooterHtml = `<!-- Trending Stories Across StreamHorse World (Retention Footer) -->
<div class="streamhorse-trending-stories" style="margin-top: 48px; padding: 24px; border-top: 2px solid #e2e8f0; background-color: #f8fafc; border-radius: 12px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
  <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 16px; flex-wrap: wrap; gap: 8px;">
    <div>
      <h3 style="margin: 0; font-size: 18px; font-weight: 800; color: #0f172a; letter-spacing: -0.02em;">Trending Stories Across StreamHorse World</h3>
      <p style="font-size: 12px; color: #64748b; margin: 4px 0 0;">Custom editorial highlights across our official StreamHorse World channels:</p>
    </div>
    <span style="font-size: 11px; font-weight: 700; background: #e0e7ff; color: #4338ca; padding: 4px 10px; border-radius: 9999px;">Editorial Override</span>
  </div>
  <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 14px;">
${cardsHtml}
  </div>
  <div style="text-align: center; margin-top: 22px;">
    <a href="https://streamhorse.tv" target="_blank" rel="noopener" style="display: inline-block; padding: 9px 22px; background: #4f46e5; color: #ffffff; font-size: 12px; font-weight: 700; border-radius: 6px; text-decoration: none;">Watch More Free Across StreamHorse World &rarr;</a>
  </div>
</div>`;

    let updatedHtml = selectedBlog.html_content;
    if (updatedHtml.includes('<!-- Trending Stories Across StreamHorse World (Retention Footer) -->')) {
      const idx = updatedHtml.indexOf('<!-- Trending Stories Across StreamHorse World (Retention Footer) -->');
      updatedHtml = updatedHtml.slice(0, idx) + customFooterHtml + '\n</div>';
    } else if (updatedHtml.includes('<!-- Trending Stories on StreamHorseTV (Retention Footer) -->')) {
      const idx = updatedHtml.indexOf('<!-- Trending Stories on StreamHorseTV (Retention Footer) -->');
      updatedHtml = updatedHtml.slice(0, idx) + customFooterHtml + '\n</div>';
    } else {
      updatedHtml += '\n' + customFooterHtml;
    }

    let customFooterMd = `\n\n---\n\n## Trending Stories Across StreamHorse World\n\n`;
    customStories.forEach(s => {
      customFooterMd += `- **[${s.world} Channel]** [${s.title}](${s.url})\n`;
    });
    customFooterMd += `\nExplore more free across [StreamHorse World](https://streamhorse.tv).\n`;

    let updatedMd = selectedBlog.markdown_content;
    if (updatedMd.includes('## Trending Stories Across StreamHorse World')) {
      const idx = updatedMd.indexOf('## Trending Stories Across StreamHorse World');
      updatedMd = updatedMd.slice(0, idx) + customFooterMd.slice(customFooterMd.indexOf('## Trending Stories Across StreamHorse World'));
    } else if (updatedMd.includes('## Trending Stories on StreamHorseTV')) {
      const idx = updatedMd.indexOf('## Trending Stories on StreamHorseTV');
      updatedMd = updatedMd.slice(0, idx) + customFooterMd.slice(customFooterMd.indexOf('## Trending Stories Across StreamHorse World'));
    } else {
      updatedMd += customFooterMd;
    }

    setSelectedBlog(prev => ({
      ...prev,
      html_content: updatedHtml,
      markdown_content: updatedMd
    }));
    setShowFooterEditor(false);

    try {
      const res = await fetch(`/api/blogs/${selectedBlog.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ html_content: updatedHtml, markdown_content: updatedMd })
      });
      if (res.ok) {
        setStatusMsg('Applied and saved customized retention footer.');
      } else {
        setStatusMsg('Applied locally (save to DB failed).');
      }
    } catch {
      setStatusMsg('Applied locally (save to DB failed).');
    }
    setTimeout(() => setStatusMsg(null), 4000);
  };

  const handleGenerateAll = async () => {
    setIsGenerating(true);
    setGenerationStep('1/4 Video Summaries');
    setStatusMsg(`Generating 11 SEO Articles & 5-Min AI Show Script (${listMode === 'unranked' ? 'Unranked Spotlight' : 'Ranked Countdown'})...`);

    const steps = ['1/4 Video Summaries', '2/4 Script & Roundup', '3/4 World Articles', 'Finishing...'];
    let stepIdx = 0;
    const stepTimer = setInterval(() => {
      stepIdx = Math.min(steps.length - 1, stepIdx + 1);
      setGenerationStep(steps[stepIdx]);
    }, 4000);

    const controller = new AbortController();
    const clientTimeout = setTimeout(() => controller.abort(), 75000);

    try {
      const res = await fetch('/api/blogs/generate-all', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ week_batch: initialWeekBatch, listMode }),
        signal: controller.signal
      });
      const data = await res.json();
      if (data.status === 'success' || data.success) {
        setGenerationMeta({
          modelUsed: data.modelUsed || 'gemini',
          durationMs: data.durationMs || 0,
          fallbackTriggered: Boolean(data.fallbackTriggered),
          fallbackReason: data.fallbackReason || null
        });
        const secs = data.durationMs ? ` in ${(data.durationMs / 1000).toFixed(1)}s` : '';
        setStatusMsg(`Successfully generated ${data.totalGenerated || data.total_generated || 12} blogs and scripts${secs}.`);
        await fetchBlogList();
        setTimeout(() => setStatusMsg(null), 6000);
      } else {
        alert('Generation failed: ' + (data.error || 'Unknown error'));
        setStatusMsg(null);
      }
    } catch (err) {
      const msg = err.name === 'AbortError' ? 'Generation timed out after 75s. Please retry.' : err.message;
      alert('Error during blog generation: ' + msg);
      setStatusMsg(null);
    } finally {
      clearInterval(stepTimer);
      clearTimeout(clientTimeout);
      setGenerationStep('');
      setIsGenerating(false);
    }
  };

  // Structured parsers for rich Live Preview
  const parsedBlog = useMemo(() => {
    if (!selectedBlog || !selectedBlog.html_content || activeType === 'ai_show_script') {
      return { lead: '', items: [], footerHtml: '' };
    }
    return parseBlogContent(selectedBlog.html_content);
  }, [selectedBlog, activeType]);

  const parsedScript = useMemo(() => {
    if (!selectedBlog || !selectedBlog.html_content || activeType !== 'ai_show_script') {
      return [];
    }
    return parseScriptContent(selectedBlog.html_content);
  }, [selectedBlog, activeType]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 md:p-6 bg-slate-950/75 backdrop-blur-xs animate-fadeIn">
      <div className="bg-white dark:bg-[#131c31] rounded-2xl shadow-2xl max-w-6xl w-full border border-slate-200 dark:border-[rgba(148,163,184,0.18)] flex flex-col max-h-[94vh] overflow-hidden">
        
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 dark:border-[rgba(148,163,184,0.14)] flex items-center justify-between bg-slate-50 dark:bg-[#0f172a]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-[#162033] border border-slate-200 dark:border-[rgba(148,163,184,0.18)] text-slate-600 dark:text-slate-300 flex items-center justify-center">
              <PenTool className="w-4 h-4" strokeWidth={1.75} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-900 dark:text-[#f8fafc] tracking-tight">
                  StreamHorse 11-Article Studio &amp; AI Show Script
                </h2>
                <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-indigo-50 text-indigo-700 dark:bg-[rgba(99,102,241,0.16)] dark:text-indigo-200 border border-indigo-200 dark:border-[rgba(99,102,241,0.3)] tabular-nums">
                  {initialWeekBatch || 'Current Week'}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Ready-to-publish content for GoDaddy CMS, WordPress, Substack &amp; AI Countdown Host Teleprompter
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {generationMeta && (
              <span
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium bg-slate-100 dark:bg-[#162033] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-[rgba(148,163,184,0.18)] tabular-nums"
                title={
                  generationMeta.fallbackTriggered
                    ? `Template fallback used${generationMeta.fallbackReason ? `: ${generationMeta.fallbackReason}` : ''}`
                    : `Model: ${generationMeta.modelUsed}${generationMeta.fallbackReason ? ` (${generationMeta.fallbackReason})` : ''}`
                }
              >
                {generationMeta.fallbackTriggered ? (
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-400" strokeWidth={1.75} />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" strokeWidth={1.75} />
                )}
                <span>
                  {generationMeta.fallbackTriggered
                    ? 'Standard Template Used'
                    : `AI Draft Ready · ${(generationMeta.durationMs / 1000).toFixed(1)}s`}
                </span>
              </span>
            )}
            <button
              onClick={handleGenerateAll}
              disabled={isGenerating}
              className="px-3.5 py-1.5 bg-[#4f46e5] hover:bg-[#4338ca] disabled:opacity-50 text-white rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer"
              title={`Regenerate all 11 articles and 5-min show script (${listMode})`}
            >
              {isGenerating ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={1.75} />
              ) : (
                <Sparkles className="w-3.5 h-3.5" strokeWidth={1.75} />
              )}
              <span>
                {isGenerating
                  ? generationStep || 'Generating Studio...'
                  : `Regenerate All 11 (${listMode === 'unranked' ? 'Spotlight' : 'Countdown'})`}
              </span>
            </button>
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-[#1e293b] transition-colors cursor-pointer"
              aria-label="Close blog studio"
            >
              <X className="w-4 h-4" strokeWidth={1.75} />
            </button>
          </div>
        </div>

        {/* Status Notification Banner */}
        {statusMsg && (
          <div className="px-6 py-2 bg-indigo-50 dark:bg-[rgba(99,102,241,0.16)] border-b border-indigo-200 dark:border-[#6366f1]/30 text-indigo-700 dark:text-indigo-200 text-xs font-medium flex items-center justify-between">
            <span>{statusMsg}</span>
            <button onClick={() => setStatusMsg(null)} className="text-slate-400 hover:text-slate-700 dark:hover:text-white ml-4 cursor-pointer">
              <X className="w-3.5 h-3.5" strokeWidth={1.75} />
            </button>
          </div>
        )}

        {/* Quiet AI Review Reminder Line */}
        <div className="px-6 py-2 bg-slate-100 dark:bg-[#0f172a]/70 border-b border-slate-200 dark:border-[rgba(148,163,184,0.14)] text-slate-600 dark:text-slate-300 text-xs flex items-center gap-2">
          <AlertTriangle className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400 shrink-0" strokeWidth={1.75} />
          <span>
            <strong className="font-semibold text-slate-800 dark:text-slate-100">Human review note:</strong> AI summaries only reference each video’s title and description. Verify each video before recording or publishing.
          </span>
        </div>

        {/* 1. Single Split Consolidated Control Bar */}
        <div className="px-6 py-3 border-b border-slate-200 dark:border-[rgba(148,163,184,0.14)] bg-white dark:bg-[#131c31] flex flex-wrap items-center justify-between gap-3">
          {/* Left Side: Primary Content Switcher */}
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-[#0f172a] p-1 rounded-xl border border-slate-200/60 dark:border-[rgba(148,163,184,0.14)]">
            <button
              onClick={() => setActiveType('top_10_refresh')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer flex items-center gap-1.5 ${
                activeType === 'top_10_refresh'
                  ? 'bg-[#4f46e5] text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              <Star className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>Top 10 Picks Refresh</span>
            </button>

            <button
              onClick={() => setActiveType('world_specific')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer flex items-center gap-1.5 ${
                activeType === 'world_specific'
                  ? 'bg-[#4f46e5] text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              <Globe className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>10 World Blogs</span>
            </button>

            <button
              onClick={() => setActiveType('ai_show_script')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer flex items-center gap-1.5 ${
                activeType === 'ai_show_script'
                  ? 'bg-[#4f46e5] text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              <Mic className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>5-Min AI Show Script</span>
            </button>
          </div>

          {/* Middle: Creative Pass Structure Toggle */}
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-[#0f172a] p-1 rounded-xl border border-slate-200/60 dark:border-[rgba(148,163,184,0.14)]" title="Choose Countdown vs Spotlight">
            <span className="text-[10px] font-semibold text-slate-400 px-1.5 uppercase tracking-wider">Mode:</span>
            <button
              onClick={() => setListMode('ranked')}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer flex items-center gap-1.5 ${
                listMode === 'ranked'
                  ? 'bg-[#4f46e5] text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>Ranked Countdown</span>
            </button>
            <button
              onClick={() => setListMode('unranked')}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer flex items-center gap-1.5 ${
                listMode === 'unranked'
                  ? 'bg-[#4f46e5] text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              <Star className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>Unranked Spotlight</span>
            </button>
          </div>

          {/* Right Side: View Mode Pill Toggle & Action Buttons */}
          {selectedBlog && (
            <div className="flex items-center gap-1.5 flex-wrap">
              {/* Rendered vs HTML vs Markdown Toggle */}
              <div className="inline-flex rounded-lg border border-slate-200 dark:border-[rgba(148,163,184,0.14)] p-0.5 bg-slate-50 dark:bg-[#0f172a]">
                <button
                  onClick={() => setViewFormat('rendered')}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    viewFormat === 'rendered'
                      ? 'bg-white dark:bg-[#1e293b] text-indigo-600 dark:text-[#f8fafc] shadow-2xs'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  Live Preview
                </button>
                <button
                  onClick={() => setViewFormat('html')}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    viewFormat === 'html'
                      ? 'bg-white dark:bg-[#1e293b] text-indigo-600 dark:text-[#f8fafc] shadow-2xs'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  HTML Code
                </button>
                <button
                  onClick={() => setViewFormat('markdown')}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    viewFormat === 'markdown'
                      ? 'bg-white dark:bg-[#1e293b] text-indigo-600 dark:text-[#f8fafc] shadow-2xs'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  Markdown
                </button>
              </div>

              {/* Copy Buttons */}
              {activeType !== 'ai_show_script' && (
                <button
                  onClick={handleCopyForGoDaddy}
                  className="px-2.5 py-1.5 bg-indigo-50 hover:bg-indigo-100 dark:bg-[rgba(99,102,241,0.16)] dark:hover:bg-[rgba(99,102,241,0.28)] text-indigo-700 dark:text-indigo-200 border border-indigo-200 dark:border-[#6366f1]/40 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer"
                  title="Copy formatted rich text (headings, bold, lists & links) ready to paste straight into GoDaddy's visual editor"
                >
                  {copiedFormat === 'godaddy' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" strokeWidth={1.75} />
                  ) : (
                    <ClipboardCopy className="w-3.5 h-3.5 text-indigo-500 dark:text-indigo-300" strokeWidth={1.75} />
                  )}
                  <span>{copiedFormat === 'godaddy' ? 'Copied for GoDaddy' : 'Copy for GoDaddy'}</span>
                </button>
              )}

              <button
                onClick={() => handleCopy(selectedBlog.html_content, 'html')}
                className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-[#162033] dark:hover:bg-[#1c2940] text-slate-700 dark:text-[#e2e8f0] border border-slate-200 dark:border-[rgba(148,163,184,0.2)] rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 cursor-pointer"
                title="Copy raw HTML code"
              >
                {copiedFormat === 'html' ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" strokeWidth={1.75} />
                ) : (
                  <Copy className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} />
                )}
                <span>{copiedFormat === 'html' ? 'Copied HTML' : 'Copy HTML'}</span>
              </button>

              <button
                onClick={() => handleCopy(selectedBlog.markdown_content, 'markdown')}
                className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-[#162033] dark:hover:bg-[#1c2940] text-slate-700 dark:text-[#e2e8f0] border border-slate-200 dark:border-[rgba(148,163,184,0.2)] rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 cursor-pointer"
                title="Copy Markdown for Substack or Google Docs"
              >
                {copiedFormat === 'markdown' ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" strokeWidth={1.75} />
                ) : (
                  <FileText className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} />
                )}
                <span>{copiedFormat === 'markdown' ? 'Copied MD' : 'Copy MD'}</span>
              </button>

              {/* Trending Footer Override Button (Only for articles) */}
              {activeType !== 'ai_show_script' && (
                <button
                  onClick={() => setShowFooterEditor(!showFooterEditor)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 cursor-pointer border ${
                    showFooterEditor
                      ? 'bg-[#4f46e5] text-white border-[#4f46e5]'
                      : 'bg-slate-100 hover:bg-slate-200 dark:bg-[#162033] dark:hover:bg-[#1c2940] text-slate-700 dark:text-[#e2e8f0] border-slate-200 dark:border-[rgba(148,163,184,0.2)]'
                  }`}
                  title="Customize the 3 cross-world Trending Stories retention links"
                >
                  {showFooterEditor ? (
                    <X className="w-3.5 h-3.5" strokeWidth={1.75} />
                  ) : (
                    <Link2 className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} />
                  )}
                  <span>{showFooterEditor ? 'Close Footer' : 'Edit Trending Footer'}</span>
                </button>
              )}

              {/* WordPress 1-Click Publisher Buttons */}
              {activeType !== 'ai_show_script' && (
                <>
                  <button
                    onClick={() => handlePublishToWordPress('draft')}
                    disabled={isPublishingWp !== null}
                    className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-[#162033] dark:hover:bg-[#1c2940] disabled:opacity-50 text-slate-700 dark:text-[#e2e8f0] border border-slate-200 dark:border-[rgba(148,163,184,0.2)] rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 cursor-pointer"
                    title="Send article directly to WordPress as Draft"
                  >
                    {isPublishingWp === 'draft' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-400" strokeWidth={1.75} />
                    ) : (
                      <Upload className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} />
                    )}
                    <span>{isPublishingWp === 'draft' ? 'Drafting...' : 'Send to WP Draft'}</span>
                  </button>
                  <button
                    onClick={() => handlePublishToWordPress('publish')}
                    disabled={isPublishingWp !== null}
                    className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-[#162033] dark:hover:bg-[#1c2940] disabled:opacity-50 text-slate-700 dark:text-[#e2e8f0] border border-slate-200 dark:border-[rgba(148,163,184,0.2)] rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 cursor-pointer"
                    title="Publish article live immediately to WordPress"
                  >
                    {isPublishingWp === 'publish' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-400" strokeWidth={1.75} />
                    ) : (
                      <Send className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} />
                    )}
                    <span>{isPublishingWp === 'publish' ? 'Publishing...' : 'Publish to WP'}</span>
                  </button>
                </>
              )}

              {/* Download File */}
              <button
                onClick={() => {
                  const ext = viewFormat === 'markdown' ? 'md' : 'html';
                  const content = viewFormat === 'markdown' ? selectedBlog.markdown_content : selectedBlog.html_content;
                  const mime = viewFormat === 'markdown' ? 'text/markdown' : 'text/html';
                  const safeTitle = selectedBlog.title.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40);
                  handleDownload(content, `${selectedBlog.week_batch}_${safeTitle}.${ext}`, mime);
                }}
                className="p-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-[#162033] dark:hover:bg-[#1c2940] text-slate-700 dark:text-[#e2e8f0] border border-slate-200 dark:border-[rgba(148,163,184,0.2)] rounded-lg text-xs transition-colors cursor-pointer"
                title="Download file to disk"
              >
                <Download className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} />
              </button>
            </div>
          )}
        </div>

        {/* Collapsible Trending Footer Editor Drawer */}
        {showFooterEditor && (
          <div className="px-6 py-3 bg-indigo-50/70 dark:bg-[#0f172a] border-b border-indigo-100 dark:border-[rgba(148,163,184,0.14)] animate-fadeIn text-xs">
            <div className="flex items-center justify-between mb-2">
              <span className="font-semibold text-indigo-900 dark:text-[#f8fafc] flex items-center gap-1.5">
                <Palette className="w-3.5 h-3.5 text-indigo-400" strokeWidth={1.75} />
                <span>Override Trending Stories Footer (Cross-Promote Other Worlds)</span>
              </span>
              <span className="text-[11px] text-slate-500">Edit titles &amp; URLs then click Apply</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-2.5">
              {customStories.map((story, sIdx) => (
                <div key={sIdx} className="bg-white dark:bg-slate-800 p-2.5 rounded-xl border border-indigo-100 dark:border-indigo-900 shadow-2xs">
                  <div className="flex items-center gap-2 mb-1.5">
                    <span className="text-[10px] font-bold text-slate-400">Story #{sIdx + 1} Channel:</span>
                    <select
                      value={story.world}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCustomStories(prev => prev.map((item, i) => i === sIdx ? { ...item, world: val } : item));
                      }}
                      className="px-1.5 py-0.5 text-[11px] font-bold rounded bg-slate-50 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-slate-700 dark:text-slate-200"
                    >
                      {WORLDS.map(w => <option key={w} value={w}>{w}</option>)}
                    </select>
                  </div>
                  <input
                    type="text"
                    value={story.title}
                    placeholder="Story Title..."
                    onChange={(e) => {
                      const val = e.target.value;
                      setCustomStories(prev => prev.map((item, i) => i === sIdx ? { ...item, title: val } : item));
                    }}
                    className="w-full px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-200 mb-1.5 focus:outline-hidden focus:border-indigo-500"
                  />
                  <input
                    type="text"
                    value={story.url}
                    placeholder="https://..."
                    onChange={(e) => {
                      const val = e.target.value;
                      setCustomStories(prev => prev.map((item, i) => i === sIdx ? { ...item, url: val } : item));
                    }}
                    className="w-full px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:outline-hidden focus:border-indigo-500"
                  />
                </div>
              ))}
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                onClick={() => setShowFooterEditor(false)}
                className="px-3 py-1 bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 text-slate-700 dark:text-slate-200 rounded-lg text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={applyCustomTrendingStories}
                className="px-3 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold shadow-xs transition-all cursor-pointer"
              >
                Apply Overrides to HTML & MD
              </button>
            </div>
          </div>
        )}

        {/* 2. Contextual World Selection Pills (ONLY shown when 'world_specific' is active) */}
        {activeType === 'world_specific' && (
          <div className="px-6 py-2 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 flex items-center gap-1.5 overflow-x-auto">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mr-1 whitespace-nowrap">
              Select Channel:
            </span>
            {WORLDS.map(w => (
              <button
                key={w}
                onClick={() => setSelectedWorld(w)}
                className={`px-2.5 py-1 rounded-full text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                  selectedWorld === w
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700'
                }`}
              >
                {w}
              </button>
            ))}
          </div>
        )}

        {/* Content Viewer Body */}
        <div className="p-6 overflow-y-auto flex-1 bg-slate-50 dark:bg-[#0b1120] text-slate-900 dark:text-slate-100 custom-scrollbar">
          {loading || loadingBlog ? (
            <div className="py-24 text-center text-slate-400 text-sm flex flex-col items-center gap-2">
              <Loader2 className="w-6 h-6 animate-spin text-indigo-400" strokeWidth={1.75} />
              <p>Loading blog content &amp; formatting preview...</p>
            </div>
          ) : !selectedBlog ? (
            <div className="py-20 text-center text-slate-500 dark:text-slate-400 flex flex-col items-center">
              <File className="w-9 h-9 text-slate-400 mb-3" strokeWidth={1.5} />
              <h3 className="text-base font-semibold text-slate-800 dark:text-[#f8fafc] mb-1">
                No blog generated yet for this selection
              </h3>
              <p className="text-xs text-slate-400 max-w-md mx-auto mb-4">
                Click &quot;Regenerate All 11&quot; above or &quot;Generate 11 Articles &amp; AI Script&quot; in the Curation Studio to curate current YouTube favorites into publication-ready articles.
              </p>
              <button
                onClick={handleGenerateAll}
                disabled={isGenerating}
                className="px-4 py-2 bg-[#4f46e5] hover:bg-[#4338ca] text-white rounded-lg text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>Generate 11 Articles Now</span>
              </button>
            </div>
          ) : (
            <div>
              {/* Blog Title & Meta Bar */}
              <div className="mb-5 pb-4 border-b border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                  <span className="px-2 py-0.5 rounded text-[11px] font-bold uppercase tracking-wider bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                    {selectedBlog.blog_type.replace(/_/g, ' ')}
                  </span>
                  {selectedBlog.world_name && (
                    <span className="px-2 py-0.5 rounded text-[11px] font-bold uppercase tracking-wider bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                      {selectedBlog.world_name} Channel
                    </span>
                  )}
                  <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                    Batch: {selectedBlog.week_batch}
                  </span>
                </div>
                <h1 className="text-xl md:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
                  {selectedBlog.title}
                </h1>
              </div>

              {/* View Format 1: Rendered Live Preview */}
              {viewFormat === 'rendered' && (
                <div>
                  {/* Article Live Preview (Top 10 Refresh or World Specific) */}
                  {activeType !== 'ai_show_script' && (
                    <div>
                      {/* Styled Lead Paragraph (no duplicate h1 or meta headers) */}
                      {parsedBlog.lead && (
                        <div
                          className="text-slate-700 dark:text-slate-300 text-sm md:text-base leading-relaxed mb-5 border-l-4 border-indigo-500 pl-4 bg-white dark:bg-slate-800/60 p-3.5 rounded-r-xl border-y border-r border-slate-200 dark:border-slate-800 shadow-2xs"
                          dangerouslySetInnerHTML={{ __html: parsedBlog.lead }}
                        />
                      )}

                      {/* Quick-Jump Index Pills */}
                      {parsedBlog.items.length > 0 && (
                        <div className="sticky top-0 z-10 -mx-6 px-6 py-2.5 mb-6 bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-md border-y border-slate-200 dark:border-slate-800 flex items-center gap-1.5 overflow-x-auto text-xs">
                          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mr-1 whitespace-nowrap">
                            Jump to:
                          </span>
                          {parsedBlog.items.map(item => (
                            <button
                              key={item.rank}
                              onClick={() => {
                                document.getElementById(`video-entry-${item.rank}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                              }}
                              className="px-2.5 py-1 rounded-md font-medium bg-white hover:bg-[#4f46e5] hover:text-white dark:bg-[#131c31] dark:hover:bg-[#4f46e5] text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-[rgba(148,163,184,0.18)] transition-colors cursor-pointer whitespace-nowrap text-[11px] inline-flex items-center gap-1"
                            >
                              {selectedBlog?.list_mode === 'unranked' ? (
                                <>
                                  <Star className="w-3 h-3" strokeWidth={1.75} />
                                  <span>{item.worldName || item.rank}</span>
                                </>
                              ) : (
                                `#${item.rank}`
                              )}
                            </button>
                          ))}
                          {parsedBlog.footerHtml && (
                            <button
                              onClick={() => {
                                document.getElementById('trending-footer')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                              }}
                              className="px-2.5 py-1 rounded-md font-bold bg-indigo-50 hover:bg-indigo-600 hover:text-white dark:bg-indigo-950/70 dark:hover:bg-indigo-600 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 transition-all cursor-pointer whitespace-nowrap text-[11px]"
                            >
                              Trending Stories ▾
                            </button>
                          )}
                        </div>
                      )}

                      {/* 2-Column Responsive Editorial Cards */}
                      {parsedBlog.items.length > 0 ? (
                        <div className="space-y-5">
                          {parsedBlog.items.map(item => (
                            <div
                              key={item.rank}
                              id={`video-entry-${item.rank}`}
                              className="bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-xs hover:border-slate-300 dark:hover:border-slate-700 transition-all scroll-mt-14"
                            >
                              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                                {/* Left Column (lg:col-span-5): Constrained 16:9 YouTube Embed */}
                                <div className="lg:col-span-5 w-full">
                                  <div className="w-full aspect-video rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700/80 shadow-md bg-black">
                                    {item.embedUrl ? (
                                      <iframe
                                        src={item.embedUrl}
                                        title={item.videoTitle}
                                        className="w-full h-full border-0"
                                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                                        allowFullScreen
                                      />
                                    ) : (
                                      <div className="w-full h-full flex items-center justify-center text-slate-500 text-xs">
                                        No preview embed available
                                      </div>
                                    )}
                                  </div>
                                </div>

                                {/* Right Column (lg:col-span-7): Metadata, Scraped Description, StreamHorse Observation & Quick Actions */}
                                <div className="lg:col-span-7 flex flex-col justify-between h-full">
                                  <div>
                                    <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                                      <span className="px-2 py-0.5 rounded text-xs font-semibold bg-[#4f46e5] text-white inline-flex items-center gap-1">
                                        {selectedBlog?.list_mode === 'unranked' ? (
                                          <>
                                            <Star className="w-3 h-3" strokeWidth={1.75} />
                                            <span>Spotlight</span>
                                          </>
                                        ) : (
                                          `#${item.rank}`
                                        )}
                                      </span>
                                      {item.worldName && (
                                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-indigo-700 dark:text-indigo-300 border border-slate-200 dark:border-slate-700">
                                          {item.worldName} Channel
                                        </span>
                                      )}
                                      {item.sourceType && (
                                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                                          item.sourceType.includes('Trusted')
                                            ? 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800'
                                            : 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                                        }`}>
                                          {item.sourceType}
                                        </span>
                                      )}
                                    </div>

                                    <h3 className="text-base md:text-lg font-bold text-slate-900 dark:text-white leading-snug mb-1.5">
                                      {item.videoTitle}
                                    </h3>

                                    <div className="text-xs text-slate-500 dark:text-slate-400 mb-3 flex items-center gap-1.5">
                                      <User className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} />
                                      <span>Channel:</span>
                                      <a
                                        href={item.channelUrl}
                                        target="_blank"
                                        rel="noopener"
                                        className="text-indigo-600 dark:text-indigo-400 hover:underline font-semibold"
                                      >
                                        {item.channelName}
                                      </a>
                                    </div>

                                    {/* Scraped YouTube Description Box */}
                                    {item.description && (
                                      <div className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-[#0f172a] p-3 rounded-lg border border-slate-200 dark:border-[rgba(148,163,184,0.14)] mb-3">
                                        <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider mb-1 flex items-center gap-1.5">
                                          <Tv className="w-3 h-3" strokeWidth={1.75} />
                                          <span>YouTube Overview</span>
                                        </div>
                                        <p className="leading-relaxed line-clamp-3 hover:line-clamp-none transition-all">
                                          {item.description}
                                        </p>
                                      </div>
                                    )}

                                    {/* StreamHorse Editorial Angle Box */}
                                    {item.observation && (
                                      <div className="bg-indigo-50 dark:bg-[rgba(99,102,241,0.12)] border border-indigo-200 dark:border-[#6366f1]/30 p-3 rounded-lg mb-3 text-indigo-900 dark:text-indigo-200 text-xs md:text-sm font-medium">
                                        <div className="text-[10px] font-semibold text-indigo-600 dark:text-indigo-300 uppercase tracking-wider mb-1 flex items-center gap-1.5">
                                          <Sparkles className="w-3 h-3" strokeWidth={1.75} />
                                          <span>The StreamHorse Observation</span>
                                        </div>
                                        <p className="italic">
                                          &quot;{item.observation}&quot;
                                        </p>
                                      </div>
                                    )}
                                  </div>

                                  {/* Action Buttons Row */}
                                  <div className="flex items-center gap-2 pt-2 border-t border-slate-200 dark:border-[rgba(148,163,184,0.14)] flex-wrap">
                                    <button
                                      onClick={() => handleCopy(item.watchUrl, `yt-${item.rank}`)}
                                      className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 dark:bg-[#162033] dark:hover:bg-[#1c2940] dark:text-[#e2e8f0] rounded text-xs font-medium transition-colors flex items-center gap-1.5 cursor-pointer border border-slate-200 dark:border-[rgba(148,163,184,0.18)]"
                                      title="Copy direct YouTube watch URL"
                                    >
                                      {copiedFormat === `yt-${item.rank}` ? (
                                        <Check className="w-3 h-3 text-emerald-400" strokeWidth={1.75} />
                                      ) : (
                                        <Link2 className="w-3 h-3 text-slate-400" strokeWidth={1.75} />
                                      )}
                                      <span>{copiedFormat === `yt-${item.rank}` ? 'Copied URL' : 'Copy YT URL'}</span>
                                    </button>

                                    <button
                                      onClick={() => handleCopy(`### #${item.rank}. ${item.videoTitle}\n- Channel: ${item.channelName} (${item.channelUrl})\n- Watch: ${item.watchUrl}\n> StreamHorse: "${item.observation}"`, `entry-${item.rank}`)}
                                      className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 dark:bg-[#162033] dark:hover:bg-[#1c2940] dark:text-[#e2e8f0] rounded text-xs font-medium transition-colors flex items-center gap-1.5 cursor-pointer border border-slate-200 dark:border-[rgba(148,163,184,0.18)]"
                                      title="Copy formatted markdown snippet of this entry"
                                    >
                                      {copiedFormat === `entry-${item.rank}` ? (
                                        <Check className="w-3 h-3 text-emerald-400" strokeWidth={1.75} />
                                      ) : (
                                        <Copy className="w-3 h-3 text-slate-400" strokeWidth={1.75} />
                                      )}
                                      <span>{copiedFormat === `entry-${item.rank}` ? 'Copied Text' : 'Copy Entry Text'}</span>
                                    </button>

                                    <a
                                      href={item.watchUrl}
                                      target="_blank"
                                      rel="noopener"
                                      className="ml-auto text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1"
                                    >
                                      <span>Watch on YouTube</span>
                                      <span>&rarr;</span>
                                    </a>
                                  </div>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div
                          dangerouslySetInnerHTML={{ __html: selectedBlog.html_content }}
                          className="streamhorse-rendered-content prose dark:prose-invert max-w-none text-slate-800 dark:text-slate-200 text-sm leading-relaxed"
                        />
                      )}

                      {/* Retention Trending Footer */}
                      {parsedBlog.footerHtml && (
                        <div id="trending-footer" className="mt-8 scroll-mt-14">
                          <div dangerouslySetInnerHTML={{ __html: parsedBlog.footerHtml }} />
                        </div>
                      )}
                    </div>
                  )}

                  {/* 5-Minute AI Show Script Teleprompter Cue-Card View */}
                  {activeType === 'ai_show_script' && (
                    <div className="space-y-4">
                      {/* Teleprompter Header Bar */}
                      <div className="bg-white dark:bg-[#131c31] border border-slate-200 dark:border-[rgba(148,163,184,0.14)] rounded-xl p-4 flex items-center justify-between flex-wrap gap-3">
                        <div>
                          <h3 className="text-sm font-bold text-slate-900 dark:text-[#f8fafc] flex items-center gap-2">
                            <Mic className="w-4 h-4 text-slate-400" strokeWidth={1.75} />
                            <span>5-Minute AI Countdown Broadcast Script</span>
                          </h3>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            Visual cue cards &amp; clean teleprompter copy for AI Host and video editors
                          </p>
                        </div>
                        <button
                          onClick={() => handleCopy(buildTeleprompterText(parsedScript, selectedBlog), 'teleprompter')}
                          className="px-3.5 py-1.5 bg-[#4f46e5] hover:bg-[#4338ca] text-white rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer"
                          title="Copy clean, formatted teleprompter script for teleprompter apps"
                        >
                          {copiedFormat === 'teleprompter' ? (
                            <Check className="w-3.5 h-3.5" strokeWidth={1.75} />
                          ) : (
                            <Copy className="w-3.5 h-3.5" strokeWidth={1.75} />
                          )}
                          <span>{copiedFormat === 'teleprompter' ? 'Copied Teleprompter Script' : 'Copy Full Teleprompter Script'}</span>
                        </button>
                      </div>

                      {/* Cue Cards */}
                      {parsedScript.map((card, cIdx) => (
                        <div
                          key={cIdx}
                          className="bg-white dark:bg-[#131c31] border border-slate-200 dark:border-[rgba(148,163,184,0.14)] rounded-xl p-5"
                        >
                          {/* Card Header */}
                          <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-100 dark:border-[rgba(148,163,184,0.12)] flex-wrap gap-2">
                            <div className="flex items-center gap-2">
                              {card.rank ? (
                                <span className="px-2.5 py-0.5 rounded text-xs font-bold bg-[#4f46e5] text-white tabular-nums">
                                  #{card.rank}
                                </span>
                              ) : (card.type === 'item' && (
                                <span className="px-2.5 py-0.5 rounded text-xs font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/25 inline-flex items-center gap-1">
                                  <Star className="w-3 h-3" strokeWidth={1.75} />
                                  <span>SPOTLIGHT</span>
                                </span>
                              ))}
                              <span className="text-sm font-semibold text-slate-900 dark:text-[#f8fafc] tracking-wide">
                                {card.label}
                              </span>
                            </div>
                            {card.timecode && (
                              <span className="font-mono text-xs font-semibold text-indigo-600 dark:text-indigo-300 bg-indigo-50 dark:bg-[#0f172a] px-2.5 py-0.5 rounded border border-indigo-200 dark:border-[rgba(148,163,184,0.18)] inline-flex items-center gap-1.5 tabular-nums">
                                <Clock className="w-3 h-3 text-slate-400" strokeWidth={1.75} />
                                <span>{card.timecode}</span>
                              </span>
                            )}
                          </div>

                          {/* Sub-cues */}
                          <div className="space-y-3">
                            {card.cues.map((cue, qIdx) => {
                              if (cue.type === 'visual') {
                                return (
                                  <div key={qIdx} className="bg-cyan-50 dark:bg-[#0f172a] border border-cyan-200 dark:border-cyan-500/25 rounded-lg p-3">
                                    <div className="flex items-center gap-1.5 text-[10px] font-semibold text-cyan-700 dark:text-cyan-400 uppercase tracking-wider mb-1">
                                      <Video className="w-3 h-3" strokeWidth={1.75} />
                                      <span>AI Visual Prompt (3–5s)</span>
                                    </div>
                                    <p className="text-xs text-cyan-900 dark:text-slate-300 italic leading-relaxed">
                                      {cue.content}
                                    </p>
                                  </div>
                                );
                              }
                              if (cue.type === 'host') {
                                return (
                                  <div key={qIdx} className="bg-slate-50 dark:bg-[#0f172a] border border-slate-200 dark:border-[rgba(148,163,184,0.14)] rounded-lg p-3.5">
                                    <div className="flex items-center gap-1.5 text-[10px] font-semibold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider mb-1.5">
                                      <Mic className="w-3 h-3" strokeWidth={1.75} />
                                      <span>[Host] Voiceover</span>
                                    </div>
                                    <p className="text-sm md:text-base text-slate-800 dark:text-slate-100 font-medium leading-relaxed font-sans">
                                      {cue.content}
                                    </p>
                                  </div>
                                );
                              }
                              if (cue.type === 'clip') {
                                return (
                                  <div key={qIdx} className="bg-emerald-50 dark:bg-[#0f172a] border border-emerald-200 dark:border-emerald-500/25 rounded-lg p-3 flex items-center justify-between flex-wrap gap-2">
                                    <div>
                                      <div className="flex items-center gap-1.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider mb-0.5">
                                        <Film className="w-3 h-3" strokeWidth={1.75} />
                                        <span>Roll Clip &amp; On-Screen Credit (8–10s)</span>
                                      </div>
                                      <p className="text-xs text-emerald-900 dark:text-slate-300 font-mono">
                                        {cue.content}
                                      </p>
                                    </div>
                                    {cue.url && (
                                      <a
                                        href={cue.url}
                                        target="_blank"
                                        rel="noopener"
                                        className="px-2.5 py-1 bg-emerald-600/10 hover:bg-emerald-600/20 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-500/30 rounded text-xs font-semibold flex items-center gap-1 transition-colors"
                                      >
                                        <span>Watch Clip</span>
                                        <span>&rarr;</span>
                                      </a>
                                    )}
                                  </div>
                                );
                              }
                              if (cue.type === 'observation') {
                                return (
                                  <div key={qIdx} className="bg-indigo-50 dark:bg-[#0f172a] border border-indigo-200 dark:border-[#6366f1]/30 rounded-lg p-3">
                                    <div className="flex items-center gap-1.5 text-[10px] font-semibold text-indigo-700 dark:text-indigo-400 uppercase tracking-wider mb-1">
                                      <Lightbulb className="w-3 h-3" strokeWidth={1.75} />
                                      <span>[Host] Observation (5–8s)</span>
                                    </div>
                                    <p className="text-sm text-slate-800 dark:text-slate-200 italic font-medium leading-relaxed">
                                      {cue.content}
                                    </p>
                                  </div>
                                );
                              }
                              if (cue.type === 'cta') {
                                return (
                                  <div key={qIdx} className="bg-slate-50 dark:bg-[#0f172a] border border-slate-200 dark:border-[rgba(148,163,184,0.14)] rounded-lg p-2.5 flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                                    <Megaphone className="w-3.5 h-3.5 text-indigo-400 shrink-0" strokeWidth={1.75} />
                                    <span className="font-semibold text-indigo-600 dark:text-indigo-400 text-[10px] uppercase tracking-wider">Call to Action:</span>
                                    <span className="text-slate-800 dark:text-slate-200">{cue.content}</span>
                                  </div>
                                );
                              }
                              // General cue (e.g. show open / outro monologue)
                              return (
                                <div key={qIdx} className="bg-slate-50 dark:bg-[#0f172a] border border-slate-200 dark:border-[rgba(148,163,184,0.14)] rounded-lg p-3.5">
                                  <div className="flex items-center gap-1.5 text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5">
                                    <Mic className="w-3 h-3" strokeWidth={1.75} />
                                    <span>Teleprompter Monologue</span>
                                  </div>
                                  <p className="text-sm md:text-base text-slate-800 dark:text-slate-100 font-medium leading-relaxed">
                                    {cue.content}
                                  </p>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* View Format 2: Raw HTML Code for GoDaddy CMS / WordPress */}
              {viewFormat === 'html' && (
                <div className="relative">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs text-slate-500 font-mono">
                      Raw CMS-Ready HTML with full &lt;h1&gt;, meta tags, and responsive iframe embeds:
                    </span>
                    <button
                      onClick={() => handleCopy(selectedBlog.html_content, 'html')}
                      className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                    >
                      {copiedFormat === 'html' ? 'Copied to clipboard!' : 'Copy Entire HTML'}
                    </button>
                  </div>
                  <pre className="p-4 bg-slate-950 text-slate-100 rounded-xl overflow-x-auto text-xs font-mono leading-relaxed max-h-[60vh] border border-slate-800">
                    <code>{selectedBlog.html_content}</code>
                  </pre>
                </div>
              )}

              {/* View Format 3: Raw Markdown for Substack / Google Docs */}
              {viewFormat === 'markdown' && (
                <div className="relative">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs text-slate-500 font-mono">
                      Raw Markdown with full # Title, headers, blockquotes, and link lists:
                    </span>
                    <button
                      onClick={() => handleCopy(selectedBlog.markdown_content, 'markdown')}
                      className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                    >
                      {copiedFormat === 'markdown' ? 'Copied to clipboard!' : 'Copy Entire Markdown'}
                    </button>
                  </div>
                  <pre className="p-4 bg-slate-950 text-slate-100 rounded-xl overflow-x-auto text-xs font-mono leading-relaxed max-h-[60vh] whitespace-pre-wrap border border-slate-800">
                    <code>{selectedBlog.markdown_content}</code>
                  </pre>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Modal Bottom Footer */}
        <div className="px-6 py-3 border-t border-slate-100 dark:border-[rgba(148,163,184,0.14)] bg-slate-50 dark:bg-[#0f172a] flex items-center justify-between text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-3.5 h-3.5 text-slate-400 shrink-0" strokeWidth={1.75} />
            <span><strong>Trending Stories</strong> retention footer automatically included.</span>
            <span>·</span>
            <span>Ready for GoDaddy CMS copy/paste or WordPress publishing.</span>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-slate-200 dark:bg-[#162033] hover:bg-slate-300 dark:hover:bg-[#1c2940] text-slate-700 dark:text-slate-200 border border-transparent dark:border-[rgba(148,163,184,0.2)] font-medium rounded-lg transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>

      </div>
    </div>
  );
}
