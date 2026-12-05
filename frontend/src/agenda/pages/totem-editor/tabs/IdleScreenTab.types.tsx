

export type MediaType = 'image' | 'video';
export type IdleMediaItem = {
  id: string;
  type: MediaType;
  url: string;
  key?: string;
  durationSeconds?: number | null;
};
export type IdleConfig = {
  enabled: boolean;
  timeoutSeconds: number;
  returnToHomeOnTouch: boolean;
  playAudio: boolean;
  playlist: IdleMediaItem[];
};
