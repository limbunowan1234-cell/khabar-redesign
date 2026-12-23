'use client';
import AuthorBadge from '@/components/AuthorBadge';

import { useEffect, useState } from 'react';
import StoryCard from '@/components/StoryCard';
import PostStoryPromo from '@/components/PostStoryPromo';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import SiteFooter from '@/components/SiteFooter';
import { stationFor, regionPath } from '@/lib/stations';
import st from './Article.module.css';
import tk from '@/components/Tracker.module.css';
import { dayText, fmtDay, trackerPath, ORIGIN_LABEL, type Tracker } from '@/lib/trackers';
import { getArticleLikes, toggleArticleLike, getUserBookmarks, toggleBookmark, getCommentLikes, toggleCommentLike, getWorkerAuthToken } from '@/lib/appwrite';
import { useAuthStore } from '@/lib/authStore';
import { trackPageView } from '@/lib/analyticsTracker';

// Week 3+25+27+28 of the Cloudflare migration (see cloudflare/README.md):
// article data, related/author article lists, view counting and images
// all read from the Worker/R2. Likes (Week 25), follows (Week 27), and
// comments (Week 28) all write to D1 directly now -- no direct Appwrite
// database calls left in this file at all.
const WORKER_URL = 'https://khabar-worker.limbunowan1234.workers.dev';

function getImageUrl(article: any): string {
  const id = article.imageFileId;
  if (!id || ['Text','null','undefined',''].includes(String(id))) return '';
  if (String(id).startsWith('http')) return id;
  return WORKER_URL + '/cdn/articles/' + id;
}

function getInitials(name: string): string {
  if (!name) return 'KD';
  const p = name.trim().split(/\s+/);
  return p.length === 1 ? p[0][0].toUpperCase() : (p[0][0] + p[p.length-1][0]).toUpperCase();
}

function fmtDate(s: string): string {
  try { return new Date(s).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }); }
  catch { return ''; }
}

function timeAgo(s: string): string {
  try {
    const diff = Date.now() - new Date(s).getTime();
    const min = Math.floor(diff / 60000);
    if (min < 1) return 'Just now';
    if (min < 60) return min + 'm ago';
    const hr = Math.floor(min / 60);
    if (hr < 24) return hr + 'h ago';
    const day = Math.floor(hr / 24);
    if (day < 7) return day + 'd ago';
    return fmtDate(s);
  } catch { return ''; }
}


function extractTags(title: string, category: string, location: string): string[] {
  if (!title) return [];
  const words = title.split(/\s+/);
  const stopwords = new Set(['The', 'A', 'An', 'In', 'On', 'At', 'For', 'And', 'Or', 'But', 'Is', 'Are', 'Was', 'Were', 'To', 'Of', 'With', 'By', 'From', 'After', 'Before', 'How', 'Why', 'What', 'When', 'Life']);
  const phrases: string[] = [];
  let current: string[] = [];
  for (const w of words) {
    const clean = w.replace(/[^a-zA-Z0-9']/g, '');
    if (clean.length > 0 && clean[0] === clean[0].toUpperCase() && /[a-zA-Z]/.test(clean[0]) && !stopwords.has(clean)) {
      current.push(clean);
    } else {
      if (current.length > 0) phrases.push(current.join(' '));
      current = [];
    }
  }
  if (current.length > 0) phrases.push(current.join(' '));

  const existing = new Set([category, location].filter(Boolean).map(s => s.toLowerCase()));
  const unique = phrases.filter(p => p.length > 2 && !existing.has(p.toLowerCase()));
  const deduped = Array.from(new Set(unique));
  return deduped.slice(0, 3);
}

// Inline **bold**, *italic* and link support, used inside paragraphs,
// headings, quotes, and table cells. Links can be written either as
// markdown [text](url) or as a bare https://... URL -- both get made
// clickable. An italic run must hug its text (no space just inside either
// asterisk) and sit outside a word, so "5 * 3 * 2" or "a*b*c" stay plain.
// Anything else in article content is still plain text.
const ITALIC_RE = /^(?<![\w*])\*(?![\s*])[^*\n]+?(?<![\s*])\*(?![\w*])$/;

function renderInline(text: string): any[] {
  return text.split(/(\*\*[^*]+\*\*|(?<![\w*])\*(?![\s*])[^*\n]+?(?<![\s*])\*(?![\w*])|\[[^\]]+\]\([^)]+\)|https?:\/\/[^\s]+)/g).map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={i}>{part.slice(2, -2)}</strong>;
    }
    if (ITALIC_RE.test(part)) {
      return <em key={i}>{renderInline(part.slice(1, -1))}</em>;
    }
    const mdLink = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (mdLink) {
      return <a key={i} href={mdLink[2]} target="_blank" rel="noopener noreferrer" style={{ color: '#c41e3a', textDecoration: 'underline' }}>{mdLink[1]}</a>;
    }
    if (/^https?:\/\//.test(part)) {
      // Trailing sentence punctuation (a period, a closing paren, etc.)
      // right after a bare URL belongs to the sentence, not the link.
      const trailing = (part.match(/[.,!?;:'")\]]+$/) || [''])[0];
      const url = trailing ? part.slice(0, -trailing.length) : part;
      return (
        <span key={i}>
          <a href={url} target="_blank" rel="noopener noreferrer" style={{ color: '#c41e3a', textDecoration: 'underline' }}>{url}</a>
          {trailing}
        </span>
      );
    }
    return part;
  });
}

// A markdown-style table: a run of consecutive lines each starting with
// "|". The first is the header row; a "|---|---|" separator row (if
// present) is dropped rather than rendered as data.
function renderTable(tableLines: string[], key: string, isDarkMode: boolean) {
  const isSeparatorRow = (cells: string[]) => cells.every((c) => /^:?-+:?$/.test(c));
  const rows = tableLines
    .map((line) => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim()))
    .filter((cells) => !isSeparatorRow(cells));
  if (rows.length === 0) return null;
  const [headerRow, ...bodyRows] = rows;

  return (
    <div key={key} style={{ margin: '28px 0', overflowX: 'auto' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
        <thead>
          <tr>
            {headerRow.map((cell, ci) => (
              <th key={ci} style={{ textAlign: 'left', padding: '10px 14px', background: isDarkMode ? '#2a2a2a' : '#f5f0e8', borderBottom: '2px solid #c41e3a', fontWeight: 800, color: isDarkMode ? '#fff' : '#1a1a1a' }}>
                {renderInline(cell)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {bodyRows.map((row, ri) => (
            <tr key={ri} style={{ borderBottom: '1px solid ' + (isDarkMode ? '#333' : '#eee') }}>
              {row.map((cell, ci) => (
                <td key={ci} style={{ padding: '10px 14px', verticalAlign: 'top', color: isDarkMode ? '#ddd' : '#333' }}>
                  {renderInline(cell)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function renderContent(content: string, isDarkMode: boolean, supportingImages?: string[]) {
  if (!content) return null;
  const lines = content.split(/\n+/).filter(p => p.trim().length > 0);
  const images = (supportingImages || []).map((raw) => {
    try { return JSON.parse(raw); } catch { return null; }
  }).filter((img) => img && img.fileId);

  // A `[[image:N]]` line (1-indexed, matching the order supporting photos
  // were uploaded in) places that specific image at an exact spot in the
  // content. Any image not referenced by a marker still falls back to the
  // old auto-spacing below, so articles written before this feature existed
  // keep rendering exactly as they did.
  const placedIndexes = new Set<number>();
  for (const line of lines) {
    const m = line.trim().match(/^\[\[image:(\d+)\]\]$/i);
    if (m) placedIndexes.add(parseInt(m[1], 10) - 1);
  }

  const renderImage = (img: any, key: string) => (
    <figure key={'img' + key} style={{ margin: '24px 0' }}>
      <img src={getImageUrl({ imageFileId: img.fileId })} alt={img.caption || ''} style={{ width: '100%', borderRadius: '10px', display: 'block' }} />
      {img.caption && <figcaption style={{ fontSize: '13px', color: isDarkMode ? '#999' : '#777', marginTop: '8px', fontStyle: 'italic', textAlign: 'center' as const }}>{img.caption}</figcaption>}
    </figure>
  );

  let firstParaDone = false;
  let imageIdx = 0;
  let blockCount = 0;
  const output: any[] = [];

  const maybeInsertImage = (key: string) => {
    blockCount++;
    if (blockCount % 3 !== 0) return;
    while (imageIdx < images.length && placedIndexes.has(imageIdx)) imageIdx++;
    if (imageIdx < images.length) {
      output.push(renderImage(images[imageIdx], key));
      imageIdx++;
    }
  };

  let i = 0;
  while (i < lines.length) {
    const trimmed = lines[i].trim();

    // Explicit placement marker: [[image:N]] (1-indexed) on its own line.
    const markerMatch = trimmed.match(/^\[\[image:(\d+)\]\]$/i);
    if (markerMatch) {
      const idx = parseInt(markerMatch[1], 10) - 1;
      if (images[idx]) output.push(renderImage(images[idx], 'm' + i));
      i++;
      continue;
    }

    // Nepali summary box: lines between [[nepali]] and [[/nepali]], each on
    // its own line. Rendered upright in Noto Sans Devanagari (the > quote
    // style is italic Georgia, which garbles Devanagari). Without a closing
    // marker the opening line is skipped and the text renders as normal
    // paragraphs, so a typo never swallows the rest of the article.
    if (/^\[\[nepali\]\]$/i.test(trimmed)) {
      let end = i + 1;
      while (end < lines.length && !/^\[\[\/nepali\]\]$/i.test(lines[end].trim())) end++;
      if (end < lines.length) {
        const body = lines.slice(i + 1, end).map((l) => l.trim());
        output.push(
          <aside key={'ne' + i} lang="ne" aria-label="नेपालीमा छोटकरीमा" style={{ margin: '28px 0', padding: '16px 18px', borderLeft: '4px solid #c41e3a', borderRadius: '8px', background: isDarkMode ? 'rgba(196, 30, 58, 0.12)' : '#fbf1f2', fontFamily: 'var(--font-noto-sans-dev), "Noto Sans Devanagari", sans-serif', fontStyle: 'normal' }}>
            <div style={{ fontSize: '14px', fontWeight: 700, color: '#c41e3a', marginBottom: '8px' }}>नेपालीमा छोटकरीमा</div>
            {body.map((l, j) => (
              <p key={j} style={{ margin: j === body.length - 1 ? 0 : '0 0 10px', fontSize: 'clamp(16px, 4.3vw, 18px)', lineHeight: 1.75, color: isDarkMode ? '#eee' : '#222' }}>{renderInline(l)}</p>
            ))}
          </aside>
        );
        i = end + 1;
        maybeInsertImage('ne' + i);
        continue;
      }
      i++;
      continue;
    }

    // Table: a run of consecutive lines that each start with "|".
    if (trimmed.startsWith('|')) {
      const tableLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        tableLines.push(lines[i]);
        i++;
      }
      const table = renderTable(tableLines, 'table' + i, isDarkMode);
      if (table) output.push(table);
      maybeInsertImage('t' + i);
      continue;
    }

    // Subheading: a line starting with one or more "#".
    if (/^#{1,6}\s+/.test(trimmed)) {
      const headingText = trimmed.replace(/^#{1,6}\s+/, '');
      output.push(
        <h2 key={'h' + i} style={{ fontSize: 'clamp(19px, 5vw, 24px)', fontWeight: 800, margin: '36px 0 16px', lineHeight: 1.3, color: isDarkMode ? '#fff' : '#111', fontFamily: 'Georgia, serif' }}>
          {renderInline(headingText)}
        </h2>
      );
      i++;
      maybeInsertImage('h' + i);
      continue;
    }

    // Bullet list: a run of 2+ consecutive lines starting with "- ", "* "
    // or "•". A single dash line (e.g. a poem's "- Author" signature) is
    // left as a normal paragraph, exactly as before.
    const BULLET = /^(?:[-•]|\*(?!\*))\s+(?=\S)/;
    if (BULLET.test(trimmed) && i + 1 < lines.length && BULLET.test(lines[i + 1].trim())) {
      const items: string[] = [];
      while (i < lines.length && BULLET.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(BULLET, ''));
        i++;
      }
      output.push(
        <ul key={'ul' + i} style={{ margin: '0 0 22px', paddingLeft: '22px', listStyle: 'none' }}>
          {items.map((it, j) => (
            <li key={j} style={{ position: 'relative', margin: '0 0 10px', paddingLeft: '4px', lineHeight: 1.7 }}>
              <span aria-hidden="true" style={{ position: 'absolute', left: '-18px', top: '0.72em', width: '7px', height: '7px', borderRadius: '50%', background: '#c41e3a' }} />
              {renderInline(it)}
            </li>
          ))}
        </ul>
      );
      maybeInsertImage('ul' + i);
      continue;
    }

    // Blockquote (unchanged, now with inline bold support).
    if (trimmed.startsWith('>')) {
      const quoteText = trimmed.replace(/^>+\s*/, '');
      output.push(
        <blockquote key={'p' + i} style={{ margin: '28px 0', padding: '4px 0 4px 20px', borderLeft: '4px solid #c41e3a', fontStyle: 'italic', fontSize: 'clamp(17px, 4.5vw, 21px)', lineHeight: '1.6', color: isDarkMode ? '#f0c0c0' : '#7a1020', fontFamily: 'Georgia, serif' }}>
          {renderInline(quoteText)}
        </blockquote>
      );
      i++;
      maybeInsertImage('q' + i);
      continue;
    }

    // Paragraph, with the drop-cap on the first one (unchanged).
    if (!firstParaDone) {
      firstParaDone = true;
      const firstChar = trimmed.charAt(0);
      const rest = trimmed.slice(1);
      output.push(
        <p key={'p' + i} style={{ margin: '0 0 20px' }}>
          <span style={{ float: 'left', fontSize: 'clamp(44px, 12vw, 64px)', lineHeight: 'clamp(38px, 10.5vw, 52px)', fontWeight: '800', paddingRight: '8px', paddingTop: '4px', color: '#c41e3a', fontFamily: 'Georgia, serif' }}>{firstChar}</span>
          {renderInline(rest)}
        </p>
      );
    } else {
      output.push(<p key={'p' + i} style={{ margin: '0 0 20px' }}>{renderInline(trimmed)}</p>);
    }
    i++;
    maybeInsertImage('p' + i);
  }
  return output;
}

function readingTime(content: string): string {
  const words = (content || '').split(' ').length;
  return Math.max(1, Math.ceil(words / 200)) + ' min read';
}

async function fetchComments(articleId: string) {
  const res = await fetch(WORKER_URL + '/comments?articleId=' + encodeURIComponent(articleId));
  if (!res.ok) return [];
  const data = await res.json();
  return data.documents || [];
}

// Week 28 of the Cloudflare migration (see cloudflare/README.md):
// comments write to D1 directly now -- Appwrite's comments collection
// is frozen as of this cutover. Unlike likes/bookmarks/follows, D1
// generates its own id client-side (comments aren't a toggle, so
// there's no Appwrite $id to reuse anymore) -- callers here don't use
// createComment's return value, they always re-fetch via
// fetchComments() afterward, so no need to construct a full comment
// object to hand back.
async function createComment(articleId: string, userId: string, authorName: string, commentText: string, parentCommentId: string | null) {
  const token = await getWorkerAuthToken();
  if (!token) throw new Error('Not authenticated');
  const id = crypto.randomUUID();
  const res = await fetch(`${WORKER_URL}/comments`, {
    method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ id, articleId, parentCommentId, userId, authorName, commentText }),
  });
  if (!res.ok) throw new Error('Failed to post comment');
  return { $id: id };
}

async function deleteComment(commentId: string) {
  const token = await getWorkerAuthToken();
  if (!token) return false;
  const res = await fetch(`${WORKER_URL}/comments/${encodeURIComponent(commentId)}`, {
    method: 'DELETE', headers: { Authorization: 'Bearer ' + token },
  });
  return res.ok;
}

async function notifyUser(targetUserId: string, fromUserId: string, type: string, message: string, articleId: string, articleSlug: string, fromUserName: string) {
  if (!targetUserId || targetUserId === fromUserId) return; // do not notify yourself
  try {
    await fetch('/api/send-notification', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: targetUserId, type, message, articleId, articleSlug, fromUserName, title: 'Khabar Darjeeling' })
    });
  } catch (err) {
    console.error('Notify failed:', err);
  }
}

const NO_RELATED: any[] = [];

export default function ArticleClient({ initialArticle, initialRelated = NO_RELATED, trackers = NO_RELATED as Tracker[] }: { initialArticle?: any; initialRelated?: any[]; trackers?: Tracker[] }) {
  const params = useParams();
  const id = decodeURIComponent((params?.id as string) || '');
  const { user } = useAuthStore();
  const [isDarkMode, setIsDarkMode] = useState(false);
  const [article, setArticle] = useState<any>(initialArticle || null);
  const [relatedArticles, setRelatedArticles] = useState<any[]>(initialRelated);
  const [authorArticles, setAuthorArticles] = useState<any[]>([]);
  const [isTranslated, setIsTranslated] = useState(false);
  const [translating, setTranslating] = useState(false);
  const [translatedTitle, setTranslatedTitle] = useState('');
  const [translatedSideHeader, setTranslatedSideHeader] = useState('');
  const [translatedContent, setTranslatedContent] = useState('');
  const [loading, setLoading] = useState(!initialArticle);
  const [comments, setComments] = useState<any[]>([]);
  const [newComment, setNewComment] = useState('');
  const [posting, setPosting] = useState(false);
  const [likeCount, setLikeCount] = useState(0);
  const [liked, setLiked] = useState(false);
  const [likeProcessing, setLikeProcessing] = useState(false);
  const [bookmarked, setBookmarked] = useState(false);
  const [shareMsg, setShareMsg] = useState('');
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [commentLikes, setCommentLikes] = useState<Record<string, number>>({});
  const [likedComments, setLikedComments] = useState<Set<string>>(new Set());
  const [replyText, setReplyText] = useState('');
  const [readProgress, setReadProgress] = useState(0);
  const [galleryIndex, setGalleryIndex] = useState(0);
  const [touchStartX, setTouchStartX] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [postingReply, setPostingReply] = useState(false);

  const isAdmin = (user as any)?.labels?.includes("admin") || user?.email === "nowanad@gmail.com";

  const [following, setFollowing] = useState(false);
  const [followLoading, setFollowLoading] = useState(false);

  function detectIsNepali(text: string): boolean {
    return /[\u0900-\u097F]/.test(text || '');
  }
  async function translateText(text: string, source: string, target: string): Promise<string> {
    if (!text || !text.trim()) return '';
    try {
      const res = await fetch('https://api.mymemory.translated.net/get?q=' + encodeURIComponent(text) + '&langpair=' + source + '|' + target);
      const data = await res.json();
      return data?.responseData?.translatedText || text;
    } catch {
      return text;
    }
  }
  async function handleTranslate() {
    if (isTranslated) {
      setIsTranslated(false);
      return;
    }
    if (translatedTitle) {
      setIsTranslated(true);
      return;
    }
    if (!article) return;
    setTranslating(true);
    try {
      const sourceIsNepali = detectIsNepali(article.title + ' ' + (article.content || ''));
      const source = sourceIsNepali ? 'ne' : 'en';
      const target = sourceIsNepali ? 'en' : 'ne';
      const newTitle = await translateText(article.title, source, target);
      const newSideHeader = article.sideHeader ? await translateText(article.sideHeader, source, target) : '';
      const paragraphs = (article.content || article.summary || '').split(/\n+/).filter((p: string) => p.trim().length > 0);
      const translatedParagraphs: string[] = [];
      for (const para of paragraphs) {
        const t = await translateText(para, source, target);
        translatedParagraphs.push(t);
      }
      setTranslatedTitle(newTitle);
      setTranslatedSideHeader(newSideHeader);
      setTranslatedContent(translatedParagraphs.join('\n\n'));
      setIsTranslated(true);
    } catch (e) {
      console.error('Translation failed:', e);
    }
    setTranslating(false);
  }
  async function checkFollowing(authorId: string) {
    if (!user || !authorId || authorId === user.$id) return;
    try {
      const res = await fetch(WORKER_URL + '/follows?followerId=' + encodeURIComponent(user.$id) + '&followingId=' + encodeURIComponent(authorId));
      if (res.ok) { const d = await res.json(); setFollowing((d.documents || []).length > 0); }
    } catch {}
  }

  async function handleFollow(authorId: string, authorName: string) {
    if (!user) { window.location.href = "/auth"; return; }
    setFollowLoading(true);
    try {
      const token = await getWorkerAuthToken();
      if (!token) return;
      const headers = { Authorization: "Bearer " + token };
      if (following) {
        await fetch(WORKER_URL + "/follows?" + new URLSearchParams({ followerId: user.$id, followingId: authorId }), { method: "DELETE", headers });
        setFollowing(false);
      } else {
        await fetch(WORKER_URL + "/follows", {
          method: "POST", headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify({ followerId: user.$id, followerName: user.name, followingId: authorId, followingName: authorName })
        });
        setFollowing(true);
      }
    } catch {}
    setFollowLoading(false);
  }

  // The same component instance is reused when navigating between articles,
  // so follow the server-rendered list for the new article.
  useEffect(() => { setRelatedArticles(initialRelated); }, [initialRelated]);
  // The shared colour tokens (--ink, --rule, --color-bg ...) switch on
  // [data-theme="dark"], so mirror this page's dark-mode toggle onto <html>.
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', isDarkMode ? 'dark' : 'light');
    return () => { document.documentElement.removeAttribute('data-theme'); };
  }, [isDarkMode]);

  useEffect(() => {
    if (!id) return;
    // Aborted on cleanup so a reader who leaves (or a re-run when the login
    // state resolves) doesn't count; the tracker also dedupes per browser.
    const viewCtrl = new AbortController();
    async function load() {
      let data: any = null;
      try {
        let res = await fetch(WORKER_URL + '/articles/' + encodeURIComponent(id));
        // Unpublished articles 404 for anonymous callers. Retry with a token
        // so the submitter and reporters/admins can still preview them from
        // their dashboards, without making every public view mint a token.
        if (res.status === 404) {
          const token = await getWorkerAuthToken();
          if (token) res = await fetch(WORKER_URL + '/articles/' + encodeURIComponent(id), { headers: { Authorization: 'Bearer ' + token } });
        }
        if (res.ok) data = await res.json();
      } catch {}
      if (data) {
        setArticle(data);
        // Real-person view: counted after 3s visible, bot-filtered; the
        // track route also bumps the lifetime views counter by doc id
        // (the route param can be a slug, the counter matches on id).
        trackPageView(id, user?.$id, data.$id, viewCtrl.signal);
        // Server already rendered related stories for this article.
        if (data.genre && initialRelated.length === 0) {
          try {
            const rRes = await fetch(WORKER_URL + '/articles?genre=' + encodeURIComponent(data.genre) + '&limit=5');
            if (rRes.ok) {
              const rData = await rRes.json();
              setRelatedArticles((rData.documents || []).filter((a: any) => a.$id !== data.$id).slice(0, 4));
            }
          } catch {}
        }
        if (data.submitterId) {
          try {
            const aRes = await fetch(WORKER_URL + '/articles?submitterId=' + encodeURIComponent(data.submitterId) + '&limit=5');
            if (aRes.ok) {
              const aData = await aRes.json();
              setAuthorArticles((aData.documents || []).filter((a: any) => a.$id !== data.$id).slice(0, 4));
            }
          } catch {}
        }
      }
      setLoading(false);
      const cms = await fetchComments(id);
      setComments(cms);
      const token = user ? await getWorkerAuthToken() : null;
      const likes = await getArticleLikes(id, token);
      setLikeCount(likes.length);
      if (user) {
        setLiked(likes.some((l: any) => l.userId === user.$id));
        const bks = await getUserBookmarks(user.$id);
        setBookmarked(bks.some((b: any) => b.articleId === id));
        if (data?.submitterId) checkFollowing(data.submitterId);
          const likesMap: Record<string, number> = {};
          const userLiked = new Set<string>();
          for (const c of cms) {
            const clikes = await getCommentLikes(c.$id, token);
            likesMap[c.$id] = clikes.length;
            if (clikes.some((l: any) => l.userId === user.$id)) {
              userLiked.add(c.$id);
            }
          }
          setCommentLikes(likesMap);
          setLikedComments(userLiked);
      }
    }
    load();
    return () => viewCtrl.abort();
  }, [id, user]);

  useEffect(() => {
    function handleScroll() {
      const scrollTop = window.scrollY;
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      const pct = docHeight > 0 ? Math.min(100, (scrollTop / docHeight) * 100) : 0;
      setReadProgress(pct);
    }
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Keyboard nav for the photo-story lightbox: arrows to browse, Escape to close.
  useEffect(() => {
    if (!lightboxOpen || !article?.galleryImageIds?.length) return;
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setLightboxOpen(false);
      if (e.key === 'ArrowLeft') setGalleryIndex((i: number) => Math.max(i - 1, 0));
      if (e.key === 'ArrowRight') setGalleryIndex((i: number) => Math.min(i + 1, article.galleryImageIds.length - 1));
    }
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [lightboxOpen, article?.galleryImageIds?.length]);

  async function handleLike() {
    if (!user) { window.location.href = '/auth'; return; }
    if (likeProcessing) return;
    setLikeProcessing(true);
    const nowLiked = await toggleArticleLike(id, user.$id);
    if (nowLiked) notifyUser(article.submitterId, user.$id, 'like', (user.name || 'Someone') + ' liked your article', id, article.slug || id, user.name || 'User');
    setLiked(nowLiked);
    setLikeCount((c) => nowLiked ? c + 1 : Math.max(0, c - 1));
    setLikeProcessing(false);
  }

  async function handleBookmark() {
    if (!user) { window.location.href = '/auth'; return; }
    const nowBookmarked = await toggleBookmark(id, user.$id);
    setBookmarked(nowBookmarked);
  }

  async function handleShare() {
    const url = window.location.href;
    if (navigator.share) {
      navigator.share({ title: article.title, url }).catch(() => {});
    } else {
      navigator.clipboard.writeText(url).then(() => {
        setShareMsg('Link copied!');
        setTimeout(() => setShareMsg(''), 2000);
      });
    }
  }

  async function handlePost() {
    if (!user) { window.location.href = '/auth'; return; }
    if (!newComment.trim()) return;
    setPosting(true);
    try {
      await createComment(id, user.$id, user.name || 'User', newComment.trim(), null);
      notifyUser(article.submitterId, user.$id, 'comment', (user.name || 'Someone') + ' commented on your article', id, article.slug || id, user.name || 'User');
      setNewComment('');
      const cms = await fetchComments(id);
      setComments(cms);
    } catch { alert('Could not post comment'); }
    setPosting(false);
  }

  async function handleReply(parentCommentId: string) {
    if (!user) { window.location.href = '/auth'; return; }
    if (!replyText.trim()) return;
    setPostingReply(true);
    try {
      await createComment(id, user.$id, user.name || 'User', replyText.trim(), parentCommentId);
      notifyUser(article.submitterId, user.$id, 'reply', (user.name || 'Someone') + ' replied to a comment on your article', id, article.slug || id, user.name || 'User');
      setReplyText('');
      setReplyingTo(null);
      const cms = await fetchComments(id);
      setComments(cms);
    } catch { alert('Could not post reply'); }
    setPostingReply(false);
  }

  async function handleDelete(commentId: string) {
    if (!confirm('Delete this comment?')) return;
    try {
      await deleteComment(commentId);
      const cms = await fetchComments(id);
      setComments(cms);
    } catch { alert('Could not delete comment'); }
  }

  async function handleCommentLike(commentId: string) {
    if (!user) { window.location.href = "/auth"; return; }
    const nowLiked = await toggleCommentLike(commentId, user.$id, id);
    setCommentLikes(prev => ({ ...prev, [commentId]: nowLiked ? (prev[commentId] || 0) + 1 : Math.max(0, (prev[commentId] || 0) - 1) }));
    setLikedComments(prev => new Set(nowLiked ? [...prev, commentId] : [...prev].filter(id => id !== commentId)));
  }

  if (loading) return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: 'linear-gradient(135deg, #c41e3a, #a01830)' }}>
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
      <img src="/assets/logo.png" alt="logo" style={{ width: '70px', height: '70px', borderRadius: '50%', border: '3px solid rgba(255,255,255,0.4)', marginBottom: '20px' }} onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
      <div style={{ width: '36px', height: '36px', border: '3px solid rgba(255,255,255,0.3)', borderTopColor: 'white', borderRadius: '50%', animation: 'spin 1s linear infinite' }} />
      <p style={{ color: 'rgba(255,255,255,0.8)', marginTop: '16px', fontSize: '14px' }}>Loading article...</p>
    </div>
  );

  if (!article && !initialArticle) return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '16px' }}>

      <div style={{ fontSize: '48px' }}>{String.fromCodePoint(0x1F4F0)}</div>
      <p style={{ fontSize: '18px', fontWeight: '600', color: '#333' }}>Article not found</p>
      <Link href="/"><button style={{ backgroundColor: '#c41e3a', color: 'white', padding: '12px 24px', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: '600' }}>Back to Home</button></Link>
    </div>
  );

  const imgUrl = getImageUrl(article);
  const author = article.submitterName || article.authorName || 'Staff Reporter';
  const avatar = article.submitterAvatar;
  const topLevelComments = comments.filter(c => !c.parentCommentId);
  const getReplies = (commentId: string) => comments.filter(c => c.parentCommentId === commentId);

  const station = stationFor(article.locationDistrict || article.location);
  const genre = article.genre || article.category;
  const place = article.locationArea ? article.locationArea + ', ' + (article.locationDistrict || article.location || '') : (article.locationDistrict || article.location || '');
  const title = isTranslated ? translatedTitle : article.title;
  const deck = isTranslated ? translatedSideHeader : article.sideHeader;
  const tags = genre ? [...[genre, (article.locationDistrict || article.location), article.locationArea].filter(Boolean), ...extractTags(article.title, genre, (article.locationDistrict || article.location))] : [];
  const pageUrl = 'https://khabardarjeeling.in/article/' + (article.slug || article.$id || id);
  const boardDate = (s: string) => { try { return new Date(s).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }).toUpperCase(); } catch { return ''; } };

  return (
    <div className={st.page}>
      {/* HEADER with the toy-train reading progress */}
      <header className={st.top}>
        <div className={st.topIn}>
          <Link href="/" className={st.brand}>
            <img src="/assets/logo.png" alt="" width={36} height={36} />
            <span><b>Khabar</b> <i>Darjeeling</i></span>
          </Link>
          <div className={st.topActions}>
            <Link href="/" className={st.homeLink}>Home</Link>
            <button type="button" className={st.themeBtn} onClick={() => setIsDarkMode(!isDarkMode)} aria-label={isDarkMode ? 'Switch to light mode' : 'Switch to dark mode'}>{isDarkMode ? '☀' : '☾'}</button>
          </div>
        </div>
        <div className={st.track} role="progressbar" aria-label="Reading progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(readProgress)}>
          <div className={st.trackDone} style={{ width: readProgress + '%' }} />
          <span className={st.train} style={{ left: `calc(${readProgress}% - ${readProgress / 100 * 30}px)` }} aria-hidden="true">🚂</span>
        </div>
      </header>

      <article className={st.article}>
        {/* HERO */}
        <div className={st.heroWrap}>
          {imgUrl && (
            <figure className={st.hero}>
              <img src={imgUrl} alt={article.imageCaption || article.title} onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
              {article.imageCaption && <figcaption>{article.imageCaption}</figcaption>}
            </figure>
          )}
          <div className={`${st.head} ${imgUrl ? '' : st.headNoImg}`}>
            <div className={st.signRow}>
              {station ? (
                <Link href={regionPath(station.name)} className={st.sign}>
                  <span className={st.signNe}>{station.ne}</span>
                  <span className={st.signEn}>{station.name}{station.note ? ' · ' + station.note : ''}</span>
                </Link>
              ) : null}
              {genre && <Link href={'/genre/' + String(genre).toLowerCase().replace(/\s+/g, '-')} className={st.genre}>{genre}</Link>}
              {article.isBreaking && <span className={st.breaking}>● Breaking</span>}
            </div>
            <h1 className={st.title}>{title}</h1>
            {deck && <p className={st.deck}>{deck}</p>}

            {/* TICKET: who, when, from, how long */}
            <div className={st.ticket}>
              <div className={st.ticketAuthor}>
                {(avatar && avatar !== 'null') ? (
                  <img src={avatar} alt="" className={st.avatar} onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
                ) : (
                  <span className={st.avatar}>{getInitials(author)}</span>
                )}
                <div className={st.authorText}>
                  <small>Reported by</small>
                  <span className={st.authorLine}>
                    {article.submitterId ? <Link href={'/profile/' + article.submitterId} className={st.authorName}>{author}</Link> : <span className={st.authorName}>{author}</span>}
                    {article.submitterId && <AuthorBadge submitterId={article.submitterId} size="sm" />}
                  </span>
                </div>
                {user && article.submitterId && article.submitterId !== user.$id && (
                  <button type="button" onClick={() => handleFollow(article.submitterId, author)} disabled={followLoading} className={`${st.follow} ${following ? st.followOn : ''}`}>
                    {followLoading ? '…' : following ? 'Following' : '+ Follow'}
                  </button>
                )}
              </div>
              <dl className={st.ticketStubs}>
                {article.publishedAt && <div><dt>Date</dt><dd>{fmtDate(article.publishedAt)}</dd></div>}
                {place && <div><dt>From</dt><dd>{place}</dd></div>}
                <div><dt>Journey</dt><dd>{readingTime(article.content)}</dd></div>
                {article.views > 0 && <div><dt>Readers</dt><dd>{article.views.toLocaleString()}</dd></div>}
              </dl>
            </div>
            <div className={st.quickActions}>
              <button type="button" className={`${st.chip} ${liked ? st.chipLiked : ''}`} onClick={handleLike} aria-pressed={liked}>{liked ? '❤️' : '🤍'} {likeCount > 0 ? likeCount : 'Like'}</button>
              <button type="button" className={`${st.chip} ${bookmarked ? st.chipSaved : ''}`} onClick={handleBookmark} aria-pressed={bookmarked}>🔖 {bookmarked ? 'Saved' : 'Save'}</button>
              <button type="button" className={`${st.chip} ${isTranslated ? st.chipOn : ''}`} onClick={handleTranslate} disabled={translating}>🌐 {translating ? 'Translating…' : isTranslated ? 'Original' : 'Translate'}</button>
              <button type="button" className={st.chip} onClick={handleShare}>🔗 {shareMsg || 'Share'}</button>
              <a href="#comments" className={st.chip}>💬 {comments.length > 0 ? comments.length : ''} Comments</a>
            </div>
            {trackers.map((t) => (
              <Link key={t.id} href={trackerPath(t.slug)} className={tk.banner}>
                <span className={t.status === 'live' ? tk.live : tk.ended}>{t.status === 'live' ? 'Live' : 'Ended'}</span>
                <span className={tk.bannerText}><b>{t.title}</b><span>{[dayText(t), t.dayAsOf ? 'latest ' + fmtDay(t.dayAsOf) : null].filter(Boolean).join(' · ') || 'Part of a Khabar Darjeeling tracker'}</span></span>
                <span className={tk.bannerGo}>Full timeline →</span>
              </Link>
            ))}
          </div>
        </div>

        {/* YOUTUBE */}
        {article.youtube_id && (
          <div className={st.column}>
            <div className={st.video}>
              <iframe src={'https://www.youtube.com/embed/' + article.youtube_id} allowFullScreen title={article.title} />
            </div>
          </div>
        )}

        {article.trackerData && (() => {
          let tracker: any = null;
          try { tracker = JSON.parse(article.trackerData); } catch {}
          if (!tracker || !tracker.items || tracker.items.length === 0) return null;
          return (
            <div className={st.column}>
              <section className={st.tracker}>
                <h2>Live: {tracker.title}</h2>
                <ul>
                  {tracker.items.map((item: any, i: number) => (
                    <li key={i}><span>{item.label}</span><b>{item.value}</b></li>
                  ))}
                </ul>
              </section>
            </div>
          );
        })()}

        {/* STORY */}
        <div className={st.column}>
          <div className={st.body}>
            {article.category === 'Photo Story' ? '' : renderContent(isTranslated ? translatedContent : (article.content || article.summary), isDarkMode, article.supportingImages)}
          </div>
        </div>

        <div className={st.column}>
          {article.galleryImageIds && article.galleryImageIds.length > 0 && (
            <div style={{ backgroundColor: isDarkMode ? '#1e1e1e' : 'white', padding: '20px 28px 28px', borderBottom: '1px solid ' + (isDarkMode ? '#333' : '#f0f0f0') }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
                <h3 style={{ fontSize: '15px', fontWeight: '800', color: isDarkMode ? '#fff' : '#1a1a1a', margin: 0 }}>Photo Gallery</h3>
                <span style={{ fontSize: '12px', fontWeight: '700', color: isDarkMode ? '#aaa' : '#888', backgroundColor: isDarkMode ? '#2a2a2a' : '#f5f5f5', padding: '3px 11px', borderRadius: '20px' }}>
                  {article.galleryImageIds.length} photo{article.galleryImageIds.length !== 1 ? 's' : ''}
                </span>
              </div>

              <div
                style={{ position: 'relative', borderRadius: '14px', overflow: 'hidden', backgroundColor: '#000', aspectRatio: '4/3', maxHeight: '560px', cursor: 'zoom-in', boxShadow: '0 10px 28px rgba(0,0,0,0.2)' }}
                onClick={() => setLightboxOpen(true)}
                onTouchStart={(e) => setTouchStartX(e.touches[0].clientX)}
                onTouchEnd={(e) => {
                  const diff = touchStartX - e.changedTouches[0].clientX;
                  if (diff > 50) setGalleryIndex((i) => Math.min(i + 1, article.galleryImageIds.length - 1));
                  if (diff < -50) setGalleryIndex((i) => Math.max(i - 1, 0));
                }}
              >
                <img key={galleryIndex} src={getImageUrl({ imageFileId: article.galleryImageIds[galleryIndex] })} alt={'Gallery photo ' + (galleryIndex + 1)} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', backgroundColor: '#000', animation: 'fadeIn 0.25s ease' }} />
                {galleryIndex > 0 && (
                  <button onClick={(e) => { e.stopPropagation(); setGalleryIndex((i) => Math.max(i - 1, 0)); }} style={{ position: 'absolute', top: '50%', left: '12px', transform: 'translateY(-50%)', width: '40px', height: '40px', borderRadius: '50%', border: 'none', backgroundColor: 'rgba(0,0,0,0.45)', color: '#fff', fontSize: '20px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>&lsaquo;</button>
                )}
                {galleryIndex < article.galleryImageIds.length - 1 && (
                  <button onClick={(e) => { e.stopPropagation(); setGalleryIndex((i) => Math.min(i + 1, article.galleryImageIds.length - 1)); }} style={{ position: 'absolute', top: '50%', right: '12px', transform: 'translateY(-50%)', width: '40px', height: '40px', borderRadius: '50%', border: 'none', backgroundColor: 'rgba(0,0,0,0.45)', color: '#fff', fontSize: '20px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>&rsaquo;</button>
                )}
                <div style={{ position: 'absolute', top: '12px', right: '12px', backgroundColor: 'rgba(0,0,0,0.55)', color: '#fff', padding: '4px 11px', borderRadius: '12px', fontSize: '11px', fontWeight: '700', letterSpacing: '0.3px' }}>
                  {galleryIndex + 1} / {article.galleryImageIds.length}
                </div>
                <div style={{ position: 'absolute', bottom: '12px', right: '12px', backgroundColor: 'rgba(0,0,0,0.5)', color: '#fff', padding: '4px 10px', borderRadius: '12px', fontSize: '11px', fontWeight: '600' }}>
                  ⤢ Tap to enlarge
                </div>
              </div>

              {article.galleryImageIds.length > 1 && (
                <div style={{ display: 'flex', gap: '8px', marginTop: '10px', overflowX: 'auto', paddingBottom: '2px' }}>
                  {article.galleryImageIds.map((fileId: string, i: number) => (
                    <img
                      key={i}
                      src={getImageUrl({ imageFileId: fileId })}
                      alt={'Thumbnail ' + (i + 1)}
                      onClick={() => setGalleryIndex(i)}
                      style={{
                        width: '64px', height: '64px', objectFit: 'cover', borderRadius: '8px', cursor: 'pointer', flexShrink: 0,
                        border: i === galleryIndex ? '2px solid #c41e3a' : '2px solid transparent',
                        opacity: i === galleryIndex ? 1 : 0.6, transition: 'opacity 0.15s ease',
                      }}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* PHOTO STORY LIGHTBOX */}
          {lightboxOpen && article.galleryImageIds && article.galleryImageIds.length > 0 && (
            <div
              onClick={() => setLightboxOpen(false)}
              style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.92)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px', animation: 'fadeIn 0.2s ease' }}
            >
              <button onClick={() => setLightboxOpen(false)} aria-label="Close" style={{ position: 'absolute', top: '16px', right: '16px', width: '40px', height: '40px', borderRadius: '50%', border: 'none', backgroundColor: 'rgba(255,255,255,0.15)', color: '#fff', fontSize: '22px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>&times;</button>
              {galleryIndex > 0 && (
                <button onClick={(e) => { e.stopPropagation(); setGalleryIndex((i) => Math.max(i - 1, 0)); }} aria-label="Previous photo" style={{ position: 'absolute', top: '50%', left: '16px', transform: 'translateY(-50%)', width: '46px', height: '46px', borderRadius: '50%', border: 'none', backgroundColor: 'rgba(255,255,255,0.15)', color: '#fff', fontSize: '24px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>&lsaquo;</button>
              )}
              {galleryIndex < article.galleryImageIds.length - 1 && (
                <button onClick={(e) => { e.stopPropagation(); setGalleryIndex((i) => Math.min(i + 1, article.galleryImageIds.length - 1)); }} aria-label="Next photo" style={{ position: 'absolute', top: '50%', right: '16px', transform: 'translateY(-50%)', width: '46px', height: '46px', borderRadius: '50%', border: 'none', backgroundColor: 'rgba(255,255,255,0.15)', color: '#fff', fontSize: '24px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>&rsaquo;</button>
              )}
              <img
                key={galleryIndex}
                src={getImageUrl({ imageFileId: article.galleryImageIds[galleryIndex] })}
                alt={'Gallery photo ' + (galleryIndex + 1)}
                onClick={(e) => e.stopPropagation()}
                style={{ maxWidth: '100%', maxHeight: '88vh', objectFit: 'contain', borderRadius: '6px', animation: 'fadeIn 0.2s ease' }}
              />
              <div style={{ position: 'absolute', bottom: '20px', left: '50%', transform: 'translateX(-50%)', color: 'rgba(255,255,255,0.85)', fontSize: '13px', fontWeight: '600' }}>
                {galleryIndex + 1} / {article.galleryImageIds.length}
              </div>
            </div>
          )}

        </div>

        {/* END OF THE LINE */}
        <div className={st.column}>
          <div className={st.endLine} aria-hidden="true"><span /><b>End of the line</b><span /></div>
          {tags.length > 0 && (
            <div className={st.tags}>
              {tags.map((tag, i) => <span key={i}>{tag}</span>)}
            </div>
          )}
          {trackers.filter((t) => t.recent && t.recent.length).map((t) => (
            <section key={t.id} className={tk.panel} aria-label={'Tracker: ' + t.title}>
              <div className={tk.panelHead}>
                <h2>{t.status === 'live' ? 'Following: ' : ''}{t.title}</h2>
                <Link href={trackerPath(t.slug)}>Full timeline →</Link>
              </div>
              <ol className={tk.timeline}>
                {t.recent!.map((u) => (
                  <li key={u.id}>
                    <div className={tk.when}><time dateTime={u.happenedOn}>{fmtDay(u.happenedOn, true)}</time>{u.day ? <b>Day {u.day}</b> : null}</div>
                    <p className={tk.entryHead}>{u.articleSlug && u.articleSlug !== article.slug ? <Link href={'/article/' + u.articleSlug}>{u.headline}</Link> : u.headline}</p>
                    {u.origin === 'auto_news' && u.sourceUrl ? (
                      <p className={tk.src}>Reported by <a href={u.sourceUrl} target="_blank" rel="noopener noreferrer">{u.sources || 'news report'}</a> <span className={tk.tag}>{ORIGIN_LABEL.auto_news}</span></p>
                    ) : u.sources ? <p className={tk.src}>Source: {u.sourceUrl ? <a href={u.sourceUrl} target="_blank" rel="noopener noreferrer">{u.sources}</a> : u.sources}</p> : null}
                  </li>
                ))}
              </ol>
            </section>
          ))}
        </div>
      </article>

      {/* REACTIONS */}
      <section className={st.reactWrap} aria-labelledby="react-title">
        <div className={st.react}>
          <h2 id="react-title" className={st.reactTitle}>Enjoyed the journey?</h2>
          <p className={st.reactSub}>Like it, keep it for later, or pass it on to someone in the hills.</p>
          <div className={st.reactBtns}>
            <button type="button" className={`${st.bigBtn} ${liked ? st.bigLiked : ''}`} onClick={handleLike} aria-pressed={liked}>
              <span aria-hidden="true">{liked ? '❤️' : '🤍'}</span>{liked ? 'Liked' : 'Like'}{likeCount > 0 ? <em>{likeCount}</em> : null}
            </button>
            <button type="button" className={`${st.bigBtn} ${bookmarked ? st.bigSaved : ''}`} onClick={handleBookmark} aria-pressed={bookmarked}>
              <span aria-hidden="true">🔖</span>{bookmarked ? 'Saved' : 'Save'}
            </button>
            <button type="button" className={st.bigBtn} onClick={handleShare}><span aria-hidden="true">🔗</span>{shareMsg || 'Share'}</button>
            <a className={`${st.bigBtn} ${st.whatsapp}`} href={'https://wa.me/?text=' + encodeURIComponent(article.title + ' ' + pageUrl)} target="_blank" rel="noopener noreferrer">
              <span aria-hidden="true">💬</span>WhatsApp
            </a>
          </div>
          <p className={st.tip}>
            <b>Have a tip on this story?</b> Email <a href="mailto:contact@khabardarjeeling.in">contact@khabardarjeeling.in</a>. Your identity will be protected.
          </p>
        </div>
      </section>

      {/* COMMENTS */}
      <section id="comments" className={st.commentsWrap} aria-labelledby="comments-title">
        <div className={st.comments}>
          <div className={st.sectionHead}>
            <h2 id="comments-title">Comments <span>({comments.length})</span></h2>
            <small>Platform talk · be kind, stay on topic</small>
          </div>
          {/* NEW COMMENT */}
          <div style={{ display: 'flex', gap: '10px', marginBottom: '24px', alignItems: 'flex-start' }}>
            <div style={{ width: '36px', height: '36px', borderRadius: '50%', backgroundColor: user ? '#c41e3a' : '#ddd', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '13px', fontWeight: '700', flexShrink: 0, marginTop: '4px' }}>
              {user ? getInitials(user.name) : '?'}
            </div>
            <div style={{ flex: 1 }}>
              <textarea value={newComment} onChange={(e) => setNewComment(e.target.value)} placeholder={user ? 'Write a comment...' : 'Login to comment'} disabled={!user} rows={3} style={{ width: '100%', padding: '12px 14px', border: '1px solid ' + (isDarkMode ? '#444' : '#ddd'), borderRadius: '12px', fontSize: '14px', backgroundColor: isDarkMode ? '#2a2a2a' : '#fafafa', color: isDarkMode ? '#fff' : '#1a1a1a', resize: 'none', outline: 'none', boxSizing: 'border-box', fontFamily: 'inherit' }} />
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '8px' }}>
                {!user && <Link href="/auth" style={{ color: '#c41e3a', fontSize: '13px', fontWeight: '600', textDecoration: 'none' }}>Login to comment ?</Link>}
                {user && <button onClick={handlePost} disabled={posting || !newComment.trim()} style={{ backgroundColor: posting ? '#999' : '#c41e3a', color: 'white', border: 'none', padding: '8px 20px', borderRadius: '20px', cursor: 'pointer', fontWeight: '700', fontSize: '14px', marginLeft: 'auto' }}>{posting ? 'Posting...' : 'Post Comment'}</button>}
              </div>
            </div>
          </div>

          {/* COMMENTS LIST */}
          {topLevelComments.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '30px 20px', color: isDarkMode ? '#666' : '#ccc' }}>
              <div style={{ fontSize: '36px', marginBottom: '8px' }}>💬</div>
              <p style={{ fontSize: '15px', fontWeight: '600', margin: 0 }}>No comments yet</p>
              <p style={{ fontSize: '13px', margin: '4px 0 0' }}>Be the first to share your thoughts!</p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {topLevelComments.map((c: any) => {
                const replies = getReplies(c.$id);
                const isReplying = replyingTo === c.$id;
                const canDelete = user && (user.$id === c.userId || isAdmin);
                return (
                  <div key={c.$id}>
                    {/* COMMENT */}
                    <div style={{ display: 'flex', gap: '10px', padding: '14px', backgroundColor: isDarkMode ? '#242424' : '#ffffff', borderRadius: '12px', border: '1px solid ' + (isDarkMode ? '#333' : '#eee'), boxShadow: '0 1px 4px rgba(0,0,0,0.04)' }}>
                      <div style={{ width: '36px', height: '36px', borderRadius: '50%', backgroundColor: '#c41e3a', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '13px', fontWeight: '700', flexShrink: 0 }}>
                        {getInitials(c.authorName || 'U')}
                      </div>
                      <div style={{ flex: 1 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '4px' }}>
                          <Link href={"/profile/" + c.userId} style={{ textDecoration: "none", color: "inherit" }}><div style={{ fontWeight: '700', fontSize: '14px', color: isDarkMode ? '#fff' : '#1a1a1a', cursor: "pointer" }}>{c.authorName || 'Anonymous'}</div></Link>
                          {c.createdAt && <div style={{ fontSize: '11px', color: isDarkMode ? '#666' : '#bbb' }}>{timeAgo(c.createdAt)}</div>}
                        </div>
                        <p style={{ margin: '0 0 8px', fontSize: '14px', color: isDarkMode ? '#ccc' : '#444', lineHeight: '1.5' }}>{c.commentText}</p>
                        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                          {replies.length > 0 && <span style={{ fontSize: '12px', color: isDarkMode ? '#888' : '#aaa' }}>{replies.length} {replies.length === 1 ? 'reply' : 'replies'}</span>}
                         <button className="reply-btn" onClick={() => handleCommentLike(c.$id)} style={{ color: likedComments.has(c.$id) ? "#c41e3a" : "#888" }}>
  {likedComments.has(c.$id) ? "❤️" : "🤍"} {commentLikes[c.$id] || 0}
</button> {user && (
                            <button className="reply-btn" onClick={() => { setReplyingTo(isReplying ? null : c.$id); setReplyText(''); }} style={{ color: '#c41e3a' }}>
                              {isReplying ? 'Cancel' : 'Reply'}
                            </button>
                          )}
                          {canDelete && (
                            <button className="del-btn" onClick={() => handleDelete(c.$id)}>Delete</button>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* REPLY INPUT */}
                    {isReplying && user && (
                      <div style={{ marginLeft: '46px', marginTop: '8px', display: 'flex', gap: '8px', alignItems: 'flex-start' }}>
                        <div style={{ width: '30px', height: '30px', borderRadius: '50%', backgroundColor: '#c41e3a', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '11px', fontWeight: '700', flexShrink: 0, marginTop: '4px' }}>
                          {getInitials(user.name)}
                        </div>
                        <div style={{ flex: 1 }}>
                          <textarea value={replyText} onChange={(e) => setReplyText(e.target.value)} placeholder={'Reply to ' + (c.authorName || 'Anonymous') + '...'} rows={2} style={{ width: '100%', padding: '10px 12px', border: '1px solid ' + (isDarkMode ? '#444' : '#ddd'), borderRadius: '10px', fontSize: '13px', backgroundColor: isDarkMode ? '#2a2a2a' : '#fafafa', color: isDarkMode ? '#fff' : '#1a1a1a', resize: 'none', outline: 'none', boxSizing: 'border-box', fontFamily: 'inherit' }} />
                          <div style={{ display: 'flex', gap: '8px', marginTop: '6px', justifyContent: 'flex-end' }}>
                            <button onClick={() => { setReplyingTo(null); setReplyText(''); }} style={{ backgroundColor: isDarkMode ? '#333' : '#f0f0f0', color: isDarkMode ? '#ddd' : '#333', border: 'none', padding: '6px 14px', borderRadius: '16px', cursor: 'pointer', fontWeight: '600', fontSize: '12px' }}>Cancel</button>
                            <button onClick={() => handleReply(c.$id)} disabled={postingReply || !replyText.trim()} style={{ backgroundColor: postingReply ? '#999' : '#c41e3a', color: 'white', border: 'none', padding: '6px 14px', borderRadius: '16px', cursor: 'pointer', fontWeight: '700', fontSize: '12px' }}>
                              {postingReply ? 'Posting...' : 'Reply'}
                            </button>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* REPLIES */}
                    {replies.length > 0 && (
                      <div style={{ marginLeft: '46px', marginTop: '8px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        {replies.map((r: any) => {
                          const canDeleteReply = user && (user.$id === r.userId || isAdmin);
                          return (
                            <div key={r.$id} style={{ display: 'flex', gap: '8px', padding: '10px 12px', backgroundColor: isDarkMode ? '#2a2a2a' : '#fafafa', borderRadius: '8px', border: '1px solid ' + (isDarkMode ? '#3a3a3a' : '#f0f0f0'), borderLeft: '3px solid #c41e3a' }}>
                              <div style={{ width: '28px', height: '28px', borderRadius: '50%', backgroundColor: '#a01830', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '11px', fontWeight: '700', flexShrink: 0 }}>
                                {getInitials(r.authorName || 'U')}
                              </div>
                              <div style={{ flex: 1 }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '3px' }}>
                                  <Link href={"/profile/" + r.userId} style={{ textDecoration: "none", color: "inherit" }}><div style={{ fontWeight: '700', fontSize: '13px', color: isDarkMode ? '#fff' : '#1a1a1a', cursor: "pointer" }}>{r.authorName || 'Anonymous'}</div></Link>
                                  {r.createdAt && <div style={{ fontSize: '10px', color: isDarkMode ? '#666' : '#bbb' }}>{timeAgo(r.createdAt)}</div>}
                                </div>
                                <p style={{ margin: '0 0 4px', fontSize: '13px', color: isDarkMode ? '#ccc' : '#444', lineHeight: '1.4' }}>{r.commentText}</p>
                                {canDeleteReply && (
                                  <button className="del-btn" onClick={() => handleDelete(r.$id)} style={{ fontSize: '11px' }}>Delete</button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* NEXT DEPARTURES: related stories */}
      {relatedArticles.length > 0 && (
        <section className={st.departWrap} aria-labelledby="related-title">
          <div className={st.departures}>
            <div className={st.departHead}>
              <h2 id="related-title">Next departures</h2>
              <span aria-hidden="true">RELATED STORIES</span>
            </div>
            <ul className={st.departList}>
              {relatedArticles.map((a: any) => {
                const pic = getImageUrl(a);
                return (
                  <li key={a.$id}>
                    <Link href={'/article/' + (a.slug || a.$id)} className={st.depart}>
                      {pic ? <img src={pic} alt="" loading="lazy" /> : <span className={st.departNoImg}>KD</span>}
                      <span className={st.departText}>
                        <span className={st.departMeta}>{a.publishedAt ? boardDate(a.publishedAt) : ''}{(a.locationDistrict || a.genre || a.category) ? ' · ' + (a.locationDistrict || a.genre || a.category) : ''}</span>
                        <span className={st.departTitle}>{a.title}</span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>
      )}

      {authorArticles.length > 0 && (
        <section className={st.moreWrap} aria-labelledby="more-title">
          <div className={st.sectionHead}>
            <h2 id="more-title">More from {article.submitterName || article.authorName || 'this author'}</h2>
          </div>
          <div className={st.moreGrid}>
            {authorArticles.map((a: any) => (
              <StoryCard key={a.$id} variant='compact' story={{ $id: a.$id, slug: a.slug, title: a.title, imageUrl: getImageUrl(a), genre: a.genre || a.category, publishedAt: a.publishedAt }} />
            ))}
          </div>
        </section>
      )}

      <div className={st.promo}>
        <PostStoryPromo
          index={String(article.$id || id || '').split('').reduce((sum: number, ch: string) => sum + ch.charCodeAt(0), 0)}
          heading="Read a story that moved you? Write yours."
          buttonLabel={'Write yours — it’s free'}
        />
        <p className={st.howWe}>
          How we report: <a href="/editorial-guidelines">Editorial Guidelines</a> · <a href="/code-of-ethics">Code of Ethics and corrections</a> · Spotted an error? <a href="/grievance">Tell us</a> or <a href="/contact">contact the newsroom</a>.
        </p>
        <p className={st.copy}>© {new Date(article.publishedAt || article.$createdAt || new Date()).getFullYear()} Khabar Darjeeling · By {author}. All rights reserved. Content may not be reproduced without permission.</p>
        <p className={st.backHome}><Link href="/">← Back to the main line</Link></p>
      </div>
      <div className={st.stripe} aria-hidden="true" />
      <SiteFooter isDarkMode={isDarkMode} />
    </div>
  );
}
