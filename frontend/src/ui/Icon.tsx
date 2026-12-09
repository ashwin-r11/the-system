/** Pixelarticons (MIT, 24 px grid, 2-unit pixels), inlined as raw SVG so they inherit currentColor and
 * render with crispEdges. Sizes snap to the device pixel ratio like the pixel font. */
import heart from 'pixelarticons/svg/heart.svg?raw';
import diamond from 'pixelarticons/svg/diamond-gem.svg?raw';
import zap from 'pixelarticons/svg/zap.svg?raw';
import feather from 'pixelarticons/svg/feather.svg?raw';
import shield from 'pixelarticons/svg/shield.svg?raw';
import book from 'pixelarticons/svg/book-open.svg?raw';
import eye from 'pixelarticons/svg/eye.svg?raw';
import users from 'pixelarticons/svg/users.svg?raw';
import fire from 'pixelarticons/svg/fire.svg?raw';
import moon from 'pixelarticons/svg/moon.svg?raw';
import bed from 'pixelarticons/svg/bed.svg?raw';
import hourglass from 'pixelarticons/svg/hourglass.svg?raw';
import crown from 'pixelarticons/svg/crown.svg?raw';
import trophy from 'pixelarticons/svg/trophy.svg?raw';
import sparkle from 'pixelarticons/svg/sparkle.svg?raw';
import volumeOn from 'pixelarticons/svg/volume-3.svg?raw';
import volumeOff from 'pixelarticons/svg/volume-x.svg?raw';
import check from 'pixelarticons/svg/check.svg?raw';
import plus from 'pixelarticons/svg/plus.svg?raw';
import undo from 'pixelarticons/svg/undo.svg?raw';
import clock from 'pixelarticons/svg/clock.svg?raw';
import lock from 'pixelarticons/svg/lock.svg?raw';
import power from 'pixelarticons/svg/power-off.svg?raw';
import notebook from 'pixelarticons/svg/notebook.svg?raw';
import list from 'pixelarticons/svg/list-box.svg?raw';
import map from 'pixelarticons/svg/map.svg?raw';
import gear from 'pixelarticons/svg/gear.svg?raw';
import home from 'pixelarticons/svg/home.svg?raw';
import more from 'pixelarticons/svg/more-horizontal.svg?raw';
import play from 'pixelarticons/svg/play.svg?raw';
import castle from 'pixelarticons/svg/castle.svg?raw';
import close from 'pixelarticons/svg/close.svg?raw';
import terminal from 'pixelarticons/svg/terminal.svg?raw';
import download from 'pixelarticons/svg/download.svg?raw';
import upload from 'pixelarticons/svg/upload.svg?raw';
import pencil from 'pixelarticons/svg/pencil.svg?raw';
import sword from 'pixelarticons/svg/sword.svg?raw';

const ICONS = {
  heart, diamond, zap, feather, shield, book, eye, users, fire, moon, bed, hourglass, crown, trophy, sparkle,
  volumeOn, volumeOff, check, plus, undo, clock, lock, power, notebook, list, map, gear, home, more, play, castle,
  close, terminal, download, upload, pencil, sword,
} as const;
export type IconName = keyof typeof ICONS;

export const STAT_ICON: Record<string, IconName> = { STR: 'zap', AGI: 'feather', VIT: 'shield', INT: 'book', FOC: 'eye', CHA: 'users' };

function inner(svg: string): string {
  const start = svg.indexOf('>') + 1;
  return svg.slice(start, svg.lastIndexOf('</svg>'));
}

const INNER: Record<string, string> = Object.fromEntries(Object.entries(ICONS).map(([k, v]) => [k, inner(v)]));

export function Icon({ name, size = 24, className = '', title }: { name: IconName; size?: number; className?: string; title?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="currentColor"
      shapeRendering="crispEdges"
      className={`inline-block flex-none ${className}`}
      aria-hidden={title ? undefined : true}
      role={title ? 'img' : undefined}
      aria-label={title}
      dangerouslySetInnerHTML={{ __html: INNER[name] }}
    />
  );
}
