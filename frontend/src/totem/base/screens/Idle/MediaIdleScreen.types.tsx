

export type ActiveMedia = { 
  id: string; 
  type: 'image' | 'video' | 'audio'; 
  src: string; 
  caption?: string; 
  overlayText?: string; 
  duration: number;
};
