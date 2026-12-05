

export type HttpError = Error & { statusCode?: number };
// Backend types for totem pages
export type PageType = 
  | 'dizimo' 
  | 'oferta' 
  | 'doacao-livre' 
  | 'oracao' 
  | 'informativos' 
  | 'programacao' 
  | 'eventos' 
  | 'sobre';
export type PageConfig = Record<string, any>;
