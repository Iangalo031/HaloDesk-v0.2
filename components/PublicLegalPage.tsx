import Link from 'next/link';
import type {ReactNode} from 'react';
import {PRIVACY_UPDATED_AT, PRIVACY_UPDATED_LABEL, PUBLIC_PRIVACY_EMAIL} from '@/lib/public-legal';
import styles from './public-legal.module.css';

type Props = {
  page: 'privacy' | 'data-deletion';
  title: string;
  intro: string;
  children: ReactNode;
};

export default function PublicLegalPage({page, title, intro, children}: Props) {
  return <main className={styles.page} aria-labelledby="legal-title">
    <header className={styles.header}>
      <Link className={styles.brand} href="/" aria-label="HaloDesk home">
        <span className={styles.brandMark} aria-hidden="true">✳</span> HaloDesk
      </Link>
      <nav className={styles.nav} aria-label="Privacy and data requests">
        <Link href="/privacy" aria-current={page === 'privacy' ? 'page' : undefined}>Privacy policy</Link>
        <Link href="/data-deletion" aria-current={page === 'data-deletion' ? 'page' : undefined}>Data deletion</Link>
      </nav>
    </header>
    <article className={styles.article}>
      <p className={styles.eyebrow}>HaloDesk · Privacy &amp; your data</p>
      <h1 id="legal-title">{title}</h1>
      <p className={styles.updated}>Last updated <time dateTime={PRIVACY_UPDATED_AT}>{PRIVACY_UPDATED_LABEL}</time></p>
      <p className={styles.intro}>{intro}</p>
      {children}
    </article>
    <footer className={styles.footer}>
      <Link href="/">← Back to HaloDesk</Link>
      <a href={`mailto:${PUBLIC_PRIVACY_EMAIL}`}>Contact HaloDesk</a>
    </footer>
  </main>;
}
