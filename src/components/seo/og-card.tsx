// The share card drawn by every opengraph-image route (next/og), in the brand palette.
// One layout keeps links that land in WhatsApp, LinkedIn, X or Slack recognisably ours.

import { ImageResponse } from 'next/og';

export const OG_SIZE = { width: 1200, height: 630 };

export interface OgCardProps {
  /** the dark pill above the title: an exam code, "Sample questions", "Readiness certificate"… */
  pill?: string;
  title: string;
  subtitle?: string;
  chips?: string[];
}

/** Long titles step down a size so they stay on two or three lines. */
const titleSize = (t: string) => (t.length > 70 ? 52 : t.length > 44 ? 60 : 68);

export function ogCard({ pill, title, subtitle, chips = [] }: OgCardProps) {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: 72,
          background: 'linear-gradient(135deg, #fff8eb 0%, #fde7c2 55%, #f7c48a 100%)', color: '#3b2414', fontFamily: 'sans-serif',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 18, fontSize: 36, fontWeight: 700 }}>
          <div style={{ width: 56, height: 56, borderRadius: 28, background: '#6b3a1a', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 30 }}>🐒</div>
          <span>Prep<span style={{ color: '#e86500' }}>Monkey</span></span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {pill && (
            <div style={{ display: 'flex' }}>
              <div style={{ fontSize: 30, fontWeight: 700, padding: '8px 22px', borderRadius: 999, background: '#6b3a1a', color: '#fff8eb' }}>{pill}</div>
            </div>
          )}
          <div style={{ fontSize: titleSize(title), fontWeight: 800, lineHeight: 1.08, letterSpacing: -1.5 }}>{title}</div>
          {subtitle && <div style={{ fontSize: 32, opacity: 0.8 }}>{subtitle}</div>}
        </div>
        <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
          {chips.map((t) => (
            <div key={t} style={{ fontSize: 24, padding: '10px 20px', borderRadius: 999, background: 'rgba(255,255,255,0.7)', border: '1px solid rgba(107,58,26,0.2)' }}>{t}</div>
          ))}
        </div>
      </div>
    ),
    OG_SIZE,
  );
}
