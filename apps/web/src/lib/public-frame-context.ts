import { AsyncLocalStorage } from 'node:async_hooks';
import type { StrataTimelineData } from '../components/strata-timeline-rail.js';

export interface AskEntryContext {
  title: string;
  href: string;
  slug: string;
  facets: Array<{ key: string; value: string }>;
}

export interface PublicFrameContext {
  asOfParam?: string;
  currentPath?: string;
  strataTimelineData?: StrataTimelineData;
  askEntryContext?: AskEntryContext;
  hasPublishedEntries?: boolean;
}

const publicFrameStore = new AsyncLocalStorage<PublicFrameContext>();

export function runWithPublicFrameContext<T>(ctx: PublicFrameContext, fn: () => T): T {
  return publicFrameStore.run(ctx, fn);
}

export function getCurrentPublicFrameContext(): PublicFrameContext | undefined {
  return publicFrameStore.getStore();
}
