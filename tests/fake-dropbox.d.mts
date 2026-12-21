export type FakeNode = {
  name: string;
  display: string;
  isFile: boolean;
  content?: Buffer;
  modified: string;
  rev: string;
  id: string;
};

export type FakeDropbox = {
  root: string;
  fetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
  calls: { method: string; path: string | null; contentType?: string | null }[];
  nodes: Map<string, FakeNode>;
  addFolder(path: string): FakeNode;
  addFile(path: string, content?: Buffer, modified?: string): FakeNode;
  reset(): void;
  setCredentialsValid(value: boolean): void;
  forceAuthFailure(value: boolean): void;
  file(path: string): FakeNode | null;
  listPaths(): string[];
  install(): () => void;
};

export function createFakeDropbox(options?: {
  root?: string;
  credentials?: { clientId: string; clientSecret: string; refreshToken: string };
  pageSize?: number;
}): FakeDropbox;
