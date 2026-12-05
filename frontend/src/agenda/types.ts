import type { LucideIcon } from 'lucide-react';

export type AgendaMenuSection = {
  id: string;
  label: string;
  items: AgendaMenuItem[];
};

export type AgendaMenuItem = {
  id: string;
  label: string;
  path: string;
  icon: LucideIcon;
  module: string;
  badge?: string;
};
