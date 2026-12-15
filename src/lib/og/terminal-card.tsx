import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';

import { OG_SIZE } from './size';

export { OG_CONTENT_TYPE, OG_SIZE } from './size';

const GREEN = '#04f4be';
const FONT_DIR = join(process.cwd(), 'node_modules/geist/dist/fonts/geist-mono');

interface TerminalCardProps {
  /** Path shown after `~/`, e.g. `cursos/git-and-github`. */
  path: string;
  /** Command on the first line, e.g. `cat curso.md`. */
  command: string;
  title: string;
  description?: string;
  /** Short facts rendered as chips in the footer, e.g. `4 horas`. A long one is trimmed. */
  meta?: string[];
  /** The chips of `meta` that have to be read complete: these are never trimmed. */
  wholeMeta?: readonly string[];
  /** Square picture beside the title (a profile photo). Falls back to `initials`. */
  avatar?: { src: string | null; initials: string };
}

const AVATAR_SIZE = 200;

const Avatar = ({ src, initials }: { src: string | null; initials: string }) => (
  <div
    style={{
      display: 'flex',
      flexShrink: 0,
      alignItems: 'center',
      justifyContent: 'center',
      width: AVATAR_SIZE,
      height: AVATAR_SIZE,
      border: `2px solid ${GREEN}`,
      boxShadow: '0 0 40px rgba(4,244,190,0.35)',
      backgroundColor: 'rgba(4,244,190,0.12)',
      color: GREEN,
      fontSize: 84,
      fontWeight: 700,
    }}
  >
    {src ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt=""
        width={AVATAR_SIZE - 4}
        height={AVATAR_SIZE - 4}
        style={{ objectFit: 'cover' }}
      />
    ) : (
      initials
    )}
  </div>
);

// Satori has no reliable multi-line clamp, so trim long strings up front.
const truncate = (text: string, max: number) =>
  text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;

const collapseWhitespace = (text: string) => text.replace(/\s+/g, ' ').trim();

let fontsPromise: Promise<{ regular: Buffer; bold: Buffer }> | null = null;
/** Geist Mono, regular and bold: read once and shared by every generated image. */
export const loadFonts = () =>
  (fontsPromise ??= Promise.all([
    readFile(join(FONT_DIR, 'GeistMono-Regular.ttf')),
    readFile(join(FONT_DIR, 'GeistMono-Bold.ttf')),
  ]).then(([regular, bold]) => ({ regular, bold })));

const Corner = ({ top, left }: { top: boolean; left: boolean }) => (
  <div
    style={{
      position: 'absolute',
      width: 36,
      height: 36,
      [top ? 'top' : 'bottom']: 28,
      [left ? 'left' : 'right']: 28,
      [top ? 'borderTop' : 'borderBottom']: `4px solid ${GREEN}`,
      [left ? 'borderLeft' : 'borderRight']: `4px solid ${GREEN}`,
    }}
  />
);

// Link-preview card in the PCN terminal style: a panel with lit corner brackets, the page's
// path as a prompt, the title in large mono type and a footer with the site's address.
export async function renderTerminalCard({
  path,
  command,
  title,
  description,
  meta = [],
  wholeMeta = [],
  avatar,
}: TerminalCardProps) {
  const { regular, bold } = await loadFonts();
  const cleanTitle = truncate(collapseWhitespace(title), 90);
  const titleSize = cleanTitle.length > 60 ? 50 : cleanTitle.length > 32 ? 60 : 72;

  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        position: 'relative',
        backgroundColor: '#000',
        backgroundImage: `radial-gradient(circle at 80% 0%, rgba(4,244,190,0.18), transparent 55%), linear-gradient(rgba(4,244,190,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(4,244,190,0.05) 1px, transparent 1px)`,
        backgroundSize: '100% 100%, 40px 40px, 40px 40px',
        fontFamily: 'Geist Mono',
        color: '#e5e5e5',
      }}
    >
      <Corner top left />
      <Corner top left={false} />
      <Corner top={false} left />
      <Corner top={false} left={false} />

      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          flex: 1,
          margin: 48,
          border: '1px solid rgba(4,244,190,0.35)',
          backgroundColor: 'rgba(0,0,0,0.6)',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '18px 28px',
            borderBottom: '1px dashed rgba(4,244,190,0.3)',
            fontSize: 22,
          }}
        >
          <div style={{ display: 'flex', color: GREEN, fontWeight: 700 }}>{'<> PCN_OS'}</div>
          <div style={{ display: 'flex', color: 'rgba(4,244,190,0.7)' }}>
            {truncate(`~/${path}`, 48)}
          </div>
        </div>

        <div style={{ display: 'flex', flex: 1, alignItems: 'center', gap: 40, padding: '0 40px' }}>
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              flex: 1,
              alignSelf: 'flex-start',
              padding: '32px 0 0',
              gap: 20,
            }}
          >
            <div style={{ display: 'flex', fontSize: 24, color: 'rgba(229,229,229,0.6)' }}>
              <span style={{ color: 'rgba(4,244,190,0.7)', marginRight: 14 }}>$</span>
              {command}
            </div>
            <div
              style={{
                display: 'flex',
                fontSize: titleSize,
                fontWeight: 700,
                lineHeight: 1.15,
                color: '#fff',
                textShadow: '0 0 24px rgba(4,244,190,0.45)',
              }}
            >
              {cleanTitle}
            </div>
            {description && (
              <div
                style={{
                  display: 'flex',
                  fontSize: 26,
                  lineHeight: 1.45,
                  color: 'rgba(229,229,229,0.72)',
                }}
              >
                {truncate(collapseWhitespace(description), avatar ? 100 : 150)}
              </div>
            )}
          </div>
          {avatar && <Avatar {...avatar} />}
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 14,
            padding: '20px 28px',
            borderTop: '1px dashed rgba(4,244,190,0.3)',
            fontSize: 22,
          }}
        >
          {meta.slice(0, 3).map((item) => (
            <div
              key={item}
              style={{
                display: 'flex',
                flexShrink: 0,
                padding: '4px 12px',
                border: '1px solid rgba(4,244,190,0.5)',
                color: GREEN,
                whiteSpace: 'nowrap',
              }}
            >
              {wholeMeta.includes(item) ? item : truncate(item, 22)}
            </div>
          ))}
          {/* Three chips fill the footer; the brand is already in the title bar. */}
          {meta.length < 3 && (
            <div style={{ display: 'flex', marginLeft: 'auto', color: 'rgba(229,229,229,0.55)' }}>
              programaconnosotros.com
            </div>
          )}
        </div>
      </div>
    </div>,
    {
      ...OG_SIZE,
      fonts: [
        { name: 'Geist Mono', data: regular, weight: 400, style: 'normal' },
        { name: 'Geist Mono', data: bold, weight: 700, style: 'normal' },
      ],
    },
  );
}
