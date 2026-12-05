import { Totem } from '@/agenda/hooks/useTotems';

// --- Card Principal ---

export interface TotemCardProps {
  totem: Totem;
  onDelete: (id: string) => void;
  onToggleStatus: (id: string, status: Totem['status']) => void;
  canSeeActivationCode: boolean;
  onResetActivationCode: (id: string) => Promise<void>;
  canUnbindDevice: boolean;
  onUnbindDevice: (id: string) => Promise<void>;
}
