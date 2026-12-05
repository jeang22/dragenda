export type IdleMedia = {
  id: string;
  type: 'image' | 'video';
  src: string;
  caption?: string;
  overlayText?: string;
  durationMs?: number;
};

/**
 * Playlist padrão da tela ociosa.
 * A empresa pode sobrescrever via painel (totemConfig.settings.idleScreen.playlist).
 */
export const idlePlaylist: IdleMedia[] = [
  {
    id: 'idle-1',
    type: 'image',
    src: '/media/idle/slide-01.jpg',
    caption: 'Informativo',
    overlayText: 'Bem-vindo(a) — toque para iniciar',
    durationMs: 8000,
  },
  {
    id: 'idle-2',
    type: 'video',
    src: '/media/idle/promo.mp4',
    caption: 'Conteúdo institucional',
    overlayText: 'Atendimento rápido e organizado',
    durationMs: 12000,
  },
];
