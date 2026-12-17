'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { IdCard, LogOut, Search, UserPen } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { signOutAndGo } from '@/components/auth/sign-out-and-go';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { secondaryItems, socialNetworks } from '@/components/ui/app-sidebar';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import type { MusicPlayer } from '@/components/music/use-music-player';
import { openGlobalSearch, useSearchShortcutLabel } from '@/components/search/global-search';
import { setDisplayMode, useDisplayMode, type OsDisplayMode } from './os-display-mode';
import { OsMusicControl } from './os-music-control';
import { NotificationCenter } from '@/components/notifications/notification-center';
import { openShortcutsDialog } from '@/components/shortcuts/shortcuts-dialog';
import { OS_PROGRAMS, type OsProgram } from './programs';
import {
  DESKTOP_WIDGETS,
  hideAllWidgets,
  setWidgetVisible,
  showAllWidgets,
  useHiddenWidgets,
} from './use-desktop-widgets';

export interface OsUser {
  id: string;
  name: string;
  email: string;
  image: string | null;
}

interface OsMenuBarProps {
  user: OsUser | null;
  focusedProgram: OsProgram | null;
  musicPlayer: MusicPlayer;
  onOpenProgram: (_program: OsProgram) => void;
  onOpenPath: (_path: string) => void;
  onOpenLauncher: () => void;
}

const menuContentClassName = 'z-7000 min-w-52';
const menuTriggerClassName =
  'rounded-sm px-2 py-0.5 outline-hidden transition-colors hover:bg-pcnGreen-200 hover:text-pcnGreen data-[state=open]:bg-pcnGreen data-[state=open]:text-black';

const DISPLAY_MODE_OPTIONS: { mode: OsDisplayMode; label: string; hint: string }[] = [
  { mode: 'full', label: 'Completo', hint: 'todos los efectos' },
  { mode: 'lite', label: 'Liviano', hint: 'para compus con pocos recursos' },
  { mode: 'classic', label: 'Clásico', hint: 'sin escritorio, lo más rápido' },
];

const programById = (id: string) => OS_PROGRAMS.find((program) => program.id === id)!;

const initials = (name: string) =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');

const formatClock = (date: Date) =>
  new Intl.DateTimeFormat('es-AR', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);

/** Rendered only on the client so the server and client markup never disagree about the time. */
const Clock = () => {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const interval = window.setInterval(() => setNow(new Date()), 15_000);
    return () => window.clearInterval(interval);
  }, []);
  return <span className="text-pcnGreen-800 tabular-nums">{now ? formatClock(now) : ''}</span>;
};

/**
 * Top bar of the desktop: PCN menu, the focused program's path, the music player, the clock and
 * the user.
 */
export function OsMenuBar({
  user,
  focusedProgram,
  musicPlayer,
  onOpenProgram,
  onOpenPath,
  onOpenLauncher,
}: OsMenuBarProps) {
  const router = useRouter();
  const shortcutLabel = useSearchShortcutLabel();
  const displayMode = useDisplayMode();
  const hiddenWidgets = useHiddenWidgets();

  return (
    <header className="fixed inset-x-0 top-0 z-5000 flex h-7 items-center gap-1 border-b border-pcnGreen-300 bg-black/85 px-2 font-mono text-xs text-pcnGreen-900 backdrop-blur-xl">
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger
          data-os-menu-trigger
          className={cn(menuTriggerClassName, 'flex group items-center gap-1.5')}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/logo.webp"
            alt=""
            className="size-4 shrink-0 object-contain group-data-[state=open]:brightness-0"
          />
          <span className="font-semibold text-pcnGreen text-glow group-data-[state=open]:text-black group-data-[state=open]:text-shadow-none">
            PCN_OS
          </span>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className={menuContentClassName}>
          <DropdownMenuLabel className="flex items-center justify-between gap-4 text-[10px] font-normal tracking-[0.18em] text-pcnGreen-600 uppercase">
            <span>{'// pcn_os'}</span>
            <span className="flex items-center gap-1.5">
              <span className="size-1.5 animate-pulse rounded-full bg-pcnGreen shadow-[0_0_6px_rgba(4,244,190,0.9)]" />
              online
            </span>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => onOpenProgram(programById('historia'))}>
            Acerca de programaConNosotros
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={onOpenLauncher}>Todos los programas</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => openGlobalSearch()}>Buscar…</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => openShortcutsDialog()}>
            Atajos de teclado
            <span className="ml-auto pl-4 text-[10px] text-pcnGreen-600">?</span>
          </DropdownMenuItem>
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>Modo de PCN OS</DropdownMenuSubTrigger>
            <DropdownMenuSubContent className={menuContentClassName}>
              <DropdownMenuRadioGroup
                value={displayMode}
                onValueChange={(value) => setDisplayMode(value as OsDisplayMode)}
              >
                {DISPLAY_MODE_OPTIONS.map((option) => (
                  <DropdownMenuRadioItem key={option.mode} value={option.mode}>
                    <span className="flex flex-col">
                      <span>{option.label}</span>
                      <span className="text-[10px] text-muted-foreground">{option.hint}</span>
                    </span>
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
          {/* PCN OS liviano doesn't draw the widgets at all. */}
          {displayMode === 'full' && (
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>Widgets del escritorio</DropdownMenuSubTrigger>
              <DropdownMenuSubContent className={menuContentClassName}>
                {DESKTOP_WIDGETS.map((widget) => (
                  <DropdownMenuCheckboxItem
                    key={widget.id}
                    checked={!hiddenWidgets.includes(widget.id)}
                    onCheckedChange={(checked) => setWidgetVisible(widget.id, checked)}
                    // Stay open to toggle several in a row.
                    onSelect={(event) => event.preventDefault()}
                  >
                    {widget.label}
                  </DropdownMenuCheckboxItem>
                ))}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  disabled={hiddenWidgets.length === 0}
                  onSelect={() => showAllWidgets()}
                >
                  Mostrar todos
                </DropdownMenuItem>
                <DropdownMenuItem
                  disabled={hiddenWidgets.length === DESKTOP_WIDGETS.length}
                  onSelect={() => hideAllWidgets()}
                >
                  Ocultar todos
                </DropdownMenuItem>
              </DropdownMenuSubContent>
            </DropdownMenuSub>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>Redes</DropdownMenuSubTrigger>
            <DropdownMenuSubContent className={menuContentClassName}>
              {socialNetworks.map((network) => (
                <DropdownMenuItem key={network.title} asChild>
                  <a href={network.url} target="_blank" rel="noopener noreferrer">
                    {network.title}
                  </a>
                </DropdownMenuItem>
              ))}
            </DropdownMenuSubContent>
          </DropdownMenuSub>
          {secondaryItems.map((item) => (
            <DropdownMenuItem key={item.title} asChild>
              <a href={item.url} target="_blank" rel="noopener noreferrer">
                {item.title}
              </a>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>

      {focusedProgram && (
        <span className="px-2 text-pcnGreen">~/{focusedProgram.name.toLowerCase()}</span>
      )}

      <div className="ml-auto flex items-center gap-3 pr-1">
        <button
          type="button"
          onClick={() => openGlobalSearch()}
          title="Buscar en todo el sitio"
          className={cn(menuTriggerClassName, 'flex items-center gap-1.5')}
        >
          <Search className="size-3.5" />
          <span className="text-pcnGreen-600">{shortcutLabel}</span>
        </button>
        <NotificationCenter
          onNavigate={onOpenPath}
          triggerClassName={cn(menuTriggerClassName, 'py-1')}
          // Above the windows, the dock and the menu bar, like the search.
          layerClassName="z-6500"
        />
        <OsMusicControl
          player={musicPlayer}
          menuTriggerClassName={menuTriggerClassName}
          menuContentClassName={menuContentClassName}
        />
        <Clock />
        {user ? (
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger className={cn(menuTriggerClassName, 'flex items-center gap-1.5')}>
              <Avatar className="size-5">
                <AvatarImage src={user.image ?? undefined} alt={user.name} />
                <AvatarFallback className="bg-pcnGreen/15 text-[9px] font-semibold text-pcnGreen">
                  {initials(user.name)}
                </AvatarFallback>
              </Avatar>
              <span className="max-w-40 truncate">{user.name}</span>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className={menuContentClassName}>
              <DropdownMenuLabel className="font-normal">
                <span className="block truncate font-semibold">{user.name}</span>
                <span className="block truncate text-xs text-muted-foreground">{user.email}</span>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem className="gap-2" onSelect={() => onOpenPath(`/perfil/${user.id}`)}>
                <IdCard className="size-4" /> Ver mi perfil
              </DropdownMenuItem>
              <DropdownMenuItem
                className="gap-2"
                onSelect={() => onOpenProgram(programById('perfil'))}
              >
                <UserPen className="size-4" /> Editar perfil
              </DropdownMenuItem>
              <DropdownMenuItem className="gap-2" onSelect={() => signOutAndGo(router)}>
                <LogOut className="size-4" /> Cerrar sesión
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : (
          <div className="flex items-center gap-1">
            <Link href="/iniciar-sesion" className={menuTriggerClassName}>
              Iniciar sesión
            </Link>
            <Link
              href="/crear-cuenta"
              className="rounded-sm bg-pcnGreen px-2 py-0.5 font-medium text-black transition-shadow hover:shadow-[0_0_12px_#04f4be]"
            >
              Crear cuenta
            </Link>
          </div>
        )}
      </div>
    </header>
  );
}
