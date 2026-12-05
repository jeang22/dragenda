import { ApiMockHandler } from './api.types';

export let apiMockHandler: ApiMockHandler | null = null;
export function setApiMockHandler(handler: ApiMockHandler | null) {
  apiMockHandler = handler;
}
