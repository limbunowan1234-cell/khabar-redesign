'use client';

import { forwardRef, useRef, useState } from 'react';
import Link from 'next/link';

// Routed through /api/image-proxy (same-origin) rather than Appwrite's
// storage URL directly. html2canvas needs to read the image's pixels to
// draw it into the export canvas, which requires either a same-origin
// image or a CORS-clean cross-origin load — a same-origin proxy sidesteps
// the whole question instead of depending on Appwrite's CORS config
// matching whatever origin the page happens to be served from.
function getImageUrl(a: any): string {
  const id = a?.imageFileId;
  if (!id || ['Text', 'null', 'undefined', ''].includes(String(id))) return '';
  if (String(id).startsWith('http')) return id;
  return '/api/image-proxy?id=' + id + '&bucket=article-image';
}

function shortDescription(article: any): string {
  const raw = (article?.content || article?.sideHeader || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  return raw.length > 220 ? raw.slice(0, 220).trim() + '…' : raw;
}

interface Props {
  darjeelingArticles: any[];
  otherDistrictArticles: any[];
  topHeadline: any;
  otherNews: any[];
}

export default function DailyUpdatesPosterClient({ darjeelingArticles, otherDistrictArticles, topHeadline, otherNews }: Props) {
  const posterRef = useRef<HTMLDivElement>(null);
  const slidesRef = useRef<HTMLDivElement>(null);
  const [downloading, setDownloading] = useState(false);
  const [downloadFormat, setDownloadFormat] = useState<'image' | 'pdf' | null>(null);
  const [status, setStatus] = useState('');
  // Generated status images, kept so they can be shared/saved together and
  // previewed on the page (long-press to save is the last-resort fallback).
  const [statusFiles, setStatusFiles] = useState<{ file: File; url: string }[]>([]);

  const selectedDate = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  const year = new Date().getFullYear();

  // PNG export: three 1080x1920 (9:16) status slides — top headline,
  // Darjeeling, and Kalimpong/Kurseong + other news — sized for WhatsApp /
  // Instagram / Facebook stories. The slides live in an off-screen container;
  // onclone moves that container on-screen inside html2canvas's cloned
  // document so it's actually rendered.
  async function downloadStatusSlides() {
    const root = slidesRef.current;
    if (!root) return;
    setDownloading(true);
    setDownloadFormat('image');
    setStatus('Generating status images…');
    try {
      const imgs = Array.from(root.querySelectorAll('img'));
      await Promise.all(imgs.map((img) => (img.complete && img.naturalWidth > 0) ? Promise.resolve() : new Promise((resolve) => {
        img.addEventListener('load', resolve, { once: true });
        img.addEventListener('error', resolve, { once: true });
      })));
      if ((document as any).fonts?.ready) await (document as any).fonts.ready;

      const html2canvas = (await import('html2canvas')).default;
      const slides = Array.from(root.querySelectorAll<HTMLElement>('[data-slide]'));
      const fileDate = selectedDate.replace(/\s+/g, '-');
      const generated: { file: File; url: string }[] = [];

      for (let i = 0; i < slides.length; i++) {
        const slide = slides[i];
        fitSlide(slide);
        setStatus(`Generating image ${i + 1} of ${slides.length}…`);
        const canvas = await html2canvas(slide, {
          backgroundColor: '#fffdf5',
          scale: 1,
          width: SLIDE_W,
          height: SLIDE_H,
          logging: false,
          useCORS: true,
          allowTaint: true,
          onclone: (doc) => {
            const wrap = doc.querySelector<HTMLElement>('[data-slides-root]');
            if (wrap) { wrap.style.left = '0px'; wrap.style.top = '0px'; }
          },
        });
        const blob: Blob | null = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
        if (!blob) throw new Error('Canvas export failed');
        const name = `KhabarDarjeeling-Status-${fileDate}-${i + 1}.png`;
        generated.push({ file: new File([blob], name, { type: 'image/png' }), url: URL.createObjectURL(blob) });
      }

      statusFiles.forEach((f) => URL.revokeObjectURL(f.url));
      setStatusFiles(generated);

      // Phones (iPhone especially) only allow one download per tap, so
      // where the share sheet can take files we stop here and let the user
      // tap "Save / Share all 3" — that fresh tap is what lets the share
      // sheet open. Desktops get the three files downloaded directly.
      if (canShareFiles(generated.map((g) => g.file))) {
        setStatus('3 images ready — tap "Save / Share all 3" below');
      } else {
        for (const g of generated) {
          triggerDownload(g.url, g.file.name);
          await new Promise((r) => setTimeout(r, 500));
        }
        setStatus(`${generated.length} status images downloaded!`);
      }
    } catch (err) {
      console.error('Status download failed:', err);
      setStatus('Download failed — try again.');
    }
    setDownloading(false);
    setDownloadFormat(null);
  }

  async function shareStatusFiles() {
    const files = statusFiles.map((f) => f.file);
    try {
      await navigator.share({ files, title: 'Khabar Darjeeling Daily Updates' });
      setStatus('Shared!');
    } catch (err: any) {
      if (err?.name === 'AbortError') return; // user closed the share sheet
      console.error('Share failed:', err);
      setStatus('Share didn\u2019t open — long-press each image below to save it.');
    }
  }

  async function downloadPoster(format: 'image' | 'pdf') {
    if (format === 'image') return downloadStatusSlides();
    if (!posterRef.current) return;
    setDownloading(true);
    setDownloadFormat(format);
    setStatus('Generating…');
    try {
      // html2canvas snapshots whatever is currently painted — if the
      // headline image hasn't finished loading yet, it captures blank.
      const imgs = Array.from(posterRef.current.querySelectorAll('img'));
      await Promise.all(imgs.map((img) => (img.complete && img.naturalWidth > 0) ? Promise.resolve() : new Promise((resolve) => {
        img.addEventListener('load', resolve, { once: true });
        img.addEventListener('error', resolve, { once: true });
      })));

      const html2canvas = (await import('html2canvas')).default;
      const canvas = await html2canvas(posterRef.current, {
        backgroundColor: '#ffffff',
        scale: 2,
        logging: false,
        useCORS: true,
        allowTaint: true,
      });

      const { jsPDF } = await import('jspdf');
      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const imgWidth = 210;
      const imgHeight = (canvas.height * imgWidth) / canvas.width;
      pdf.addImage(imgData, 'PNG', 0, 0, imgWidth, imgHeight);
      pdf.save(`KhabarDarjeeling-DailyUpdates-${selectedDate.replace(/\s+/g, '-')}.pdf`);
      setStatus('PDF downloaded!');
    } catch (err) {
      console.error('Download failed:', err);
      setStatus('Download failed — try again.');
    }
    setDownloading(false);
    setDownloadFormat(null);
    setTimeout(() => setStatus(''), 3000);
  }

  const headlineImg = getImageUrl(topHeadline);

  return (
    <div className="du-page">
      <style>{`
        .du-page { min-height: 100vh; background-color: #f3f4f6; padding: 32px 16px; }
        .du-controls { max-width: 900px; margin: 0 auto 24px; display: flex; flex-wrap: wrap; gap: 14px; align-items: center; justify-content: space-between; background-color: white; padding: 16px; border-radius: 10px; box-shadow: 0 1px 4px rgba(0,0,0,0.1); }
        .du-controls-btns { display: flex; gap: 10px; flex-wrap: wrap; }
        .du-btn { display: flex; align-items: center; gap: 8px; padding: 10px 18px; color: white; font-weight: 700; font-size: 14px; border: none; border-radius: 8px; }
        .du-poster-wrap { max-width: 900px; margin: 0 auto; }
        .du-ready { max-width: 900px; margin: 0 auto 24px; background: white; padding: 16px; border-radius: 10px; box-shadow: 0 1px 4px rgba(0,0,0,0.1); border-left: 4px solid #16a34a; }
        .du-ready-top { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; justify-content: space-between; font-size: 15px; color: #1f2937; }
        .du-ready-hint { font-size: 13px; color: #4b5563; margin: 10px 0 12px; line-height: 1.5; }
        .du-ready-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
        .du-ready-grid img { width: 100%; display: block; border-radius: 6px; border: 1px solid #e5e7eb; -webkit-touch-callout: default; }
        .du-header { background-color: white; border-bottom: 4px solid #f59e0b; padding: 44px 32px; text-align: center; }
        .du-title { font-size: 46px; font-weight: 900; letter-spacing: -1px; color: #1f2937; margin: 0 0 12px; }
        .du-subtitle { color: #4b5563; font-size: 17px; margin: 0 0 18px; }
        .du-meta { display: flex; justify-content: center; align-items: center; gap: 12px; flex-wrap: wrap; font-size: 15px; color: #4b5563; }
        .du-date { font-weight: 700; font-size: 18px; }
        .du-content { padding: 28px 32px; }
        .du-news-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-bottom: 28px; }
        .du-col-header { background-color: #fcd34d; color: #1f2937; padding: 14px 18px; font-weight: 900; font-size: 16px; letter-spacing: 0.4px; }
        .du-col-body { background-color: #fffbeb; border: 2px solid #fcd34d; padding: 20px; min-height: 280px; }
        .du-headline-tag { background-color: #dc2626; color: white; padding: 14px 20px; font-weight: 900; font-size: 18px; display: flex; align-items: center; gap: 10px; letter-spacing: 0.4px; }
        .du-headline-body { padding: 26px; }
        .du-headline-title { font-size: 26px; font-weight: 900; color: #1f2937; margin: 0 0 10px; line-height: 1.25; }
        .du-headline-desc { font-size: 15px; line-height: 1.6; color: #374151; margin: 0; }
        .du-other { border: 4px solid #1f2937; padding: 26px; background-color: white; }
        .du-other h3 { font-size: 20px; font-weight: 900; color: #1f2937; margin: 0 0 16px; text-transform: uppercase; letter-spacing: 0.4px; }
        .du-footer { background-color: #f3f4f6; border-top: 1px solid #e5e7eb; padding: 20px 32px; text-align: center; color: #4b5563; font-size: 13px; }

        @media (max-width: 640px) {
          .du-page { padding: 16px 10px; }
          .du-controls { padding: 12px; gap: 10px; margin-bottom: 16px; }
          .du-btn { padding: 9px 14px; font-size: 12px; }
          .du-header { padding: 24px 16px; }
          .du-title { font-size: 27px; letter-spacing: -0.5px; margin-bottom: 8px; }
          .du-subtitle { font-size: 13px; margin-bottom: 12px; }
          .du-meta { font-size: 12px; gap: 8px; }
          .du-date { font-size: 14px; }
          .du-content { padding: 16px 14px; }
          .du-news-grid { grid-template-columns: 1fr; gap: 14px; margin-bottom: 18px; }
          .du-col-header { padding: 10px 14px; font-size: 13px; }
          .du-col-body { padding: 14px; min-height: 0; }
          .du-headline-tag { padding: 10px 14px; font-size: 14px; }
          .du-headline-body { padding: 16px; }
          .du-headline-title { font-size: 19px; margin-bottom: 6px; }
          .du-headline-desc { font-size: 13px; }
          .du-other { padding: 16px; border-width: 3px; }
          .du-other h3 { font-size: 15px; margin-bottom: 10px; }
          .du-footer { padding: 14px 16px; font-size: 11px; }
        }
      `}</style>

      {/* Download controls */}
      <div className="du-controls">
        <div className="du-controls-btns">
          <button
            onClick={() => downloadPoster('image')}
            disabled={downloading}
            className="du-btn"
            style={{ backgroundColor: downloading ? '#9ca3af' : '#d97706', cursor: downloading ? 'default' : 'pointer' }}
          >
            {downloading && downloadFormat === 'image' ? '⏳' : '⬇️'} Download Status PNGs (3)
          </button>
          <button
            onClick={() => downloadPoster('pdf')}
            disabled={downloading}
            className="du-btn"
            style={{ backgroundColor: downloading ? '#9ca3af' : '#dc2626', cursor: downloading ? 'default' : 'pointer' }}
          >
            {downloading && downloadFormat === 'pdf' ? '⏳' : '⬇️'} Download as PDF
          </button>
        </div>
        <span style={{ fontSize: '13px', color: '#4b5563' }}>{status || '3 status images (9:16) or a full PDF poster'}</span>
      </div>

      {statusFiles.length > 0 && (
        <div className="du-ready">
          <div className="du-ready-top">
            <strong>✅ {statusFiles.length} status images ready</strong>
            {canShareFiles(statusFiles.map((f) => f.file)) ? (
              <button className="du-btn" style={{ backgroundColor: '#16a34a', cursor: 'pointer' }} onClick={shareStatusFiles}>
                📲 Save / Share all {statusFiles.length}
              </button>
            ) : (
              <button className="du-btn" style={{ backgroundColor: '#d97706', cursor: 'pointer' }} onClick={() => statusFiles.forEach((f, i) => setTimeout(() => triggerDownload(f.url, f.file.name), i * 500))}>
                ⬇️ Download again
              </button>
            )}
          </div>
          <p className="du-ready-hint">On iPhone, tap <b>Save / Share</b> and choose <b>Save {statusFiles.length} Images</b> (goes to Photos) or WhatsApp. You can also long-press any image below to save it.</p>
          <div className="du-ready-grid">
            {statusFiles.map((f, i) => (
              <a key={f.url} href={f.url} download={f.file.name} target="_blank" rel="noopener">
                <img src={f.url} alt={`Status image ${i + 1}`} />
              </a>
            ))}
          </div>
        </div>
      )}

      {/* Poster */}
      <div className="du-poster-wrap">
        <div ref={posterRef} style={{ backgroundColor: '#f9fafb' }}>
          <div className="du-header">
            <h1 className="du-title">DAILY UPDATES</h1>
            <p className="du-subtitle">
              In Association with <strong style={{ color: '#b45309' }}>Khabar Darjeeling</strong>
            </p>
            <div className="du-meta">
              <span className="du-date">📅 {selectedDate}</span>
              <span>•</span>
              <span style={{ color: '#6b7280' }}>To help you stay informed…</span>
            </div>
          </div>

          <div className="du-content">
            {/* Two-column news */}
            <div className="du-news-grid">
              <NewsColumn title="• DARJEELING •" articles={darjeelingArticles} />
              <NewsColumn title="• KALIMPONG, KURSEONG & BEYOND •" articles={otherDistrictArticles} />
            </div>

            {/* Top headline */}
            <div style={{ marginBottom: '28px' }}>
              <div className="du-headline-tag">📈 TOP HEADLINE OF THE DAY</div>
              <div style={{ backgroundColor: 'white', border: '2px solid #dc2626' }}>
                {topHeadline ? (
                  <>
                    <div style={{ width: '100%', aspectRatio: '16/9', backgroundColor: '#d1d5db', overflow: 'hidden' }}>
                      {headlineImg ? (
                        <img src={headlineImg} alt={topHeadline.title} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                      ) : (
                        <div style={{ width: '100%', height: '100%', background: 'linear-gradient(135deg, #c41e3a, #a01830)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          <span style={{ fontSize: '48px', opacity: 0.4 }}>📰</span>
                        </div>
                      )}
                    </div>
                    <div className="du-headline-body">
                      <h2 className="du-headline-title">{topHeadline.title}</h2>
                      {shortDescription(topHeadline) && (
                        <p className="du-headline-desc">{shortDescription(topHeadline)}</p>
                      )}
                    </div>
                  </>
                ) : (
                  <div style={{ padding: '40px', textAlign: 'center', color: '#9ca3af', fontSize: '14px' }}>No headline available yet.</div>
                )}
              </div>
            </div>

            {/* Other news */}
            <div className="du-other">
              <h3>In Other News…</h3>
              {otherNews.length === 0 ? (
                <p style={{ color: '#9ca3af', fontSize: '14px', margin: 0 }}>No additional stories right now.</p>
              ) : (
                <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                  {otherNews.map((a, i) => (
                    <li key={a.$id} style={{ display: 'flex', gap: '10px', marginBottom: i < otherNews.length - 1 ? '14px' : 0, fontSize: '15px', lineHeight: 1.5, color: '#1f2937', fontWeight: 500 }}>
                      <span style={{ color: '#1f2937', fontWeight: 700, flexShrink: 0 }}>•</span>
                      <span>{a.title}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div className="du-footer">
            <p style={{ margin: 0 }}>© {year} Khabar Darjeeling | Bringing you daily updates from Darjeeling and beyond</p>
          </div>
        </div>
      </div>

      <StatusSlides
        ref={slidesRef}
        date={selectedDate}
        topHeadline={topHeadline}
        headlineImg={headlineImg}
        headlineDesc={shortDescription(topHeadline)}
        darjeelingArticles={darjeelingArticles.filter((a) => a.$id !== topHeadline?.$id)}
        otherDistrictArticles={otherDistrictArticles.filter((a) => a.$id !== topHeadline?.$id)}
        otherNews={otherNews}
      />

      <div style={{ maxWidth: '900px', margin: '20px auto 0', backgroundColor: 'white', padding: '14px 18px', borderRadius: '8px', borderLeft: '4px solid #f59e0b', boxShadow: '0 1px 4px rgba(0,0,0,0.08)', fontSize: '13px', color: '#374151' }}>
        <strong>💡 Tip:</strong> Download Status PNGs for 3 ready-to-post 9:16 images for WhatsApp status and Instagram/Facebook stories — post them in order 1 → 3. Use PDF for printing.
      </div>

      <div style={{ maxWidth: '900px', margin: '14px auto 0', textAlign: 'center' }}>
        <Link href="/" style={{ fontSize: '13px', color: '#6b7280', textDecoration: 'none' }}>← Back to Home</Link>
      </div>
    </div>
  );
}

function NewsColumn({ title, articles }: { title: string; articles: any[] }) {
  return (
    <div>
      <div className="du-col-header">{title}</div>
      <div className="du-col-body">
        {articles.length === 0 ? (
          <p style={{ color: '#a3824a', fontSize: '13px', margin: 0 }}>No recent stories yet.</p>
        ) : (
          <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {articles.map((a, i) => (
              <li key={a.$id} style={{ display: 'flex', gap: '10px', marginBottom: i < articles.length - 1 ? '14px' : 0, fontSize: '14px', lineHeight: 1.5, color: '#1f2937', fontWeight: 500 }}>
                <span style={{ color: '#b45309', fontWeight: 700, flexShrink: 0, fontSize: '17px' }}>•</span>
                <span>{a.title}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function canShareFiles(files: File[]): boolean {
  try {
    return typeof navigator !== 'undefined' && !!navigator.canShare && navigator.canShare({ files });
  } catch {
    return false;
  }
}

function triggerDownload(url: string, name: string) {
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

// ---------------------------------------------------------------------------
// Status slides (PNG export)
// ---------------------------------------------------------------------------

const SLIDE_W = 1080;
const SLIDE_H = 1920;

// Shrinks a slide's headline text step by step until everything fits inside
// 1920px, since headline counts and lengths change every day.
function fitSlide(slide: HTMLElement) {
  const max = Number(slide.dataset.fsMax || 44);
  const min = Number(slide.dataset.fsMin || 22);
  for (let fs = max; fs >= min; fs -= 1) {
    slide.style.setProperty('--fs', fs + 'px');
    slide.style.setProperty('--pad', Math.max(6, Math.round(fs * 0.4)) + 'px');
    if (slide.scrollHeight <= SLIDE_H) break;
  }
}

const SLIDE_CSS = `
  .st-root { position: fixed; left: -20000px; top: 0; z-index: -1; pointer-events: none; }
  .st-slide { position: relative; width: ${SLIDE_W}px; height: ${SLIDE_H}px; overflow: hidden; background: #fffdf5; color: #1f2937; display: flex; flex-direction: column; font-family: var(--font-inter), var(--font-noto-sans-dev), system-ui, sans-serif; margin-bottom: 20px; }
  .st-slide * { box-sizing: border-box; }
  .st-page { position: absolute; top: 30px; right: 36px; font-size: 28px; font-weight: 800; color: #94a3b8; }
  .st-head { background: #fff; text-align: center; padding: 70px 40px 40px; border-bottom: 10px solid #f39200; }
  .st-head h1 { margin: 0; font-size: 96px; line-height: 1.1; font-weight: 900; letter-spacing: -2px; color: #1e293b; }
  .st-assoc { font-size: 36px; color: #475569; margin-top: 10px; font-weight: 500; }
  .st-assoc b { color: #c2410c; font-weight: 800; }
  .st-date { margin-top: 22px; display: inline-block; background: #1e293b; color: #fff; font-size: 34px; font-weight: 700; padding: 12px 34px; border-radius: 50px; }
  .st-main { flex: 1; padding: 40px 46px 28px; display: flex; flex-direction: column; justify-content: center; gap: 28px; }
  .st-sec { border: 5px solid #fbbf24; border-radius: 16px; overflow: hidden; background: #fffbeb; }
  .st-sec h2 { margin: 0; background: #fcd34d; font-size: 36px; font-weight: 900; letter-spacing: 2px; padding: 18px 30px; color: #1e293b; }
  .st-sec.red { border-color: #dc2626; background: #fff; }
  .st-sec.red h2 { background: #dc2626; color: #fff; }
  .st-sec.dark { border-color: #1e293b; background: #fff; }
  .st-sec.dark h2 { background: #1e293b; color: #fff; }
  .st-sec ul { list-style: none; margin: 0; padding: 10px 30px 12px; }
  .st-sec li { position: relative; padding: var(--pad, 16px) 0 var(--pad, 16px) 40px; font-size: var(--fs, 40px); line-height: 1.3; font-weight: 600; border-bottom: 2px dashed #fde68a; }
  .st-sec li:last-child { border-bottom: none; }
  .st-dot { position: absolute; left: 4px; top: calc(var(--pad, 16px) + 0.45em); width: 16px; height: 16px; border-radius: 50%; background: #ea580c; }
  .st-sec.dark li { border-bottom-color: #e2e8f0; }
  .st-sec.dark .st-dot { background: #1e293b; }
  .st-empty { font-size: 30px; color: #a3824a; padding: 24px 0; }
  .st-banner { width: 100%; max-height: 700px; overflow: hidden; background: #d1d5db; }
  .st-banner img { width: 100%; height: auto; display: block; }
  .st-banner-ph { height: 480px; background: linear-gradient(135deg, #c41e3a, #a01830); display: flex; align-items: center; justify-content: center; font-size: 120px; opacity: 0.6; }
  .st-tl { padding: 30px 36px 36px; }
  .st-tl h3 { margin: 0; font-size: var(--fs, 58px); line-height: 1.15; font-weight: 900; color: #1e293b; letter-spacing: -1px; }
  .st-tl p { font-size: 32px; line-height: 1.45; color: #475569; margin: 20px 0 0; }
  .st-foot { background: #1e293b; color: #fff; text-align: center; padding: 34px 30px; }
  .st-site { font-size: 40px; font-weight: 800; color: #fbbf24; }
  .st-sub { font-size: 28px; margin-top: 8px; color: #cbd5e1; }
`;

function SlideHead({ n, total, date }: { n: number; total: number; date: string }) {
  return (
    <>
      <div className="st-page">{n}/{total}</div>
      <div className="st-head">
        <h1>DAILY UPDATES</h1>
        <div className="st-assoc">In Association with <b>Khabar Darjeeling</b></div>
        <div className="st-date">📅 {date}</div>
      </div>
    </>
  );
}

function SlideFoot() {
  return (
    <div className="st-foot">
      <div className="st-site">khabardarjeeling.in</div>
      <div className="st-sub">Bringing you daily updates from Darjeeling and beyond</div>
    </div>
  );
}

function SlideSection({ title, articles, variant = '' }: { title: string; articles: any[]; variant?: string }) {
  return (
    <div className={'st-sec ' + variant}>
      <h2>• {title} •</h2>
      <ul>
        {articles.length === 0 ? (
          <li className="st-empty" style={{ border: 'none' }}>No recent stories yet.</li>
        ) : articles.map((a) => (
          <li key={a.$id}><span className="st-dot" />{a.title}</li>
        ))}
      </ul>
    </div>
  );
}

interface SlidesProps {
  date: string;
  topHeadline: any;
  headlineImg: string;
  headlineDesc: string;
  darjeelingArticles: any[];
  otherDistrictArticles: any[];
  otherNews: any[];
}

const StatusSlides = forwardRef<HTMLDivElement, SlidesProps>(function StatusSlides(
  { date, topHeadline, headlineImg, headlineDesc, darjeelingArticles, otherDistrictArticles, otherNews },
  ref,
) {
  const total = 3;
  return (
    <div ref={ref} className="st-root" data-slides-root aria-hidden="true">
      <style>{SLIDE_CSS}</style>

      {/* 1 — Top headline */}
      <div className="st-slide" data-slide data-fs-max="58" data-fs-min="36">
        <SlideHead n={1} total={total} date={date} />
        <div className="st-main">
          <div className="st-sec red">
            <h2>📈 TOP HEADLINE OF THE DAY</h2>
            {topHeadline ? (
              <>
                <div className="st-banner">
                  {headlineImg ? <img src={headlineImg} alt="" /> : <div className="st-banner-ph">📰</div>}
                </div>
                <div className="st-tl">
                  <h3>{topHeadline.title}</h3>
                  {headlineDesc && <p>{headlineDesc}</p>}
                </div>
              </>
            ) : (
              <div className="st-tl"><p>No headline available yet.</p></div>
            )}
          </div>
        </div>
        <SlideFoot />
      </div>

      {/* 2 — Darjeeling */}
      <div className="st-slide" data-slide data-fs-max="44" data-fs-min="26">
        <SlideHead n={2} total={total} date={date} />
        <div className="st-main">
          <SlideSection title="DARJEELING" articles={darjeelingArticles} />
        </div>
        <SlideFoot />
      </div>

      {/* 3 — Kalimpong, Kurseong & beyond + other news */}
      <div className="st-slide" data-slide data-fs-max="34" data-fs-min="22">
        <SlideHead n={3} total={total} date={date} />
        <div className="st-main">
          <SlideSection title="KALIMPONG, KURSEONG & BEYOND" articles={otherDistrictArticles} />
          {otherNews.length > 0 && <SlideSection title="IN OTHER NEWS" articles={otherNews} variant="dark" />}
        </div>
        <SlideFoot />
      </div>
    </div>
  );
});
