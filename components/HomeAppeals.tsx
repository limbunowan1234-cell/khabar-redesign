'use client';

import Link from 'next/link';
import { useState } from 'react';
import AppealForm from '@/app/family-reunion/[caseCode]/AppealForm';
import s from './HomeAppeals.module.css';

// Home page block for open Family Reunion appeals. The list comes from the
// Worker's GET /reunion/public, which only returns cases an admin switched
// public with an active story consent, so with none open this renders nothing.
// The form opens in place (the Turnstile script loads only then).

export interface HomeAppeal { caseCode: string; headline: string; summary: string; photoKey: string | null }

const API = process.env.NEXT_PUBLIC_WORKER_API || 'https://api.khabardarjeeling.in';

export default function HomeAppeals({ appeals }: { appeals: HomeAppeal[] }) {
  const [open, setOpen] = useState<string | null>(null);
  if (!appeals.length) return null;
  return (
    <section className={s.box} aria-labelledby="home-appeals">
      <p className={s.eyebrow}>Family Reunion Appeal</p>
      <h2 id="home-appeals" className={s.title}>Can you help reunite a family?</h2>
      {appeals.map((a) => {
        const href = `/family-reunion/${a.caseCode.toLowerCase()}`;
        return (
          <article key={a.caseCode} className={s.card}>
            <div className={`${s.top} ${a.photoKey ? '' : s.noPhoto}`}>
              {a.photoKey && <img className={s.photo} src={`${API}/reunion/public-media/${a.photoKey}`} alt="" loading="lazy" />}
              <div>
                <h3 className={s.headline}><Link href={href}>{a.headline}</Link></h3>
                {a.summary && <p className={s.summary}>{a.summary}{a.summary.length >= 240 ? '…' : ''}</p>}
                <div className={s.ctas}>
                  <button type="button" className={s.ctaMain} aria-expanded={open === a.caseCode} onClick={() => setOpen(open === a.caseCode ? null : a.caseCode)}>
                    {open === a.caseCode ? 'Close the form' : 'I have information'}
                  </button>
                  <Link href={href} className={s.ctaAlt}>Read the full appeal</Link>
                </div>
              </div>
            </div>
            {open === a.caseCode && (
              <div className={s.formWrap}>
                <p className={s.note}>Everything you send goes only to the Khabar Darjeeling case team. Nothing is published automatically, and your name and contact details are never made public.</p>
                <AppealForm caseCode={a.caseCode} apiBase={API} siteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || ''} />
              </div>
            )}
          </article>
        );
      })}
    </section>
  );
}
