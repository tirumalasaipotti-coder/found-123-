/**
 * Lightweight in-memory Firestore-compatible store used ONLY when Firebase
 * credentials are not configured, so the local preview works end-to-end.
 */

type DocData = Record<string, unknown>;

interface WhereFilter {
  field: string;
  op: '==' | 'in';
  value: unknown;
}

class PreviewDocSnapshot {
  constructor(
    public readonly id: string,
    private readonly payload: DocData | undefined
  ) {}

  get exists(): boolean {
    return this.payload !== undefined;
  }

  data(): DocData | undefined {
    return this.payload ? structuredClone(this.payload) : undefined;
  }
}

class PreviewQuerySnapshot {
  constructor(public readonly docs: PreviewQueryDocSnapshot[]) {}

  get empty(): boolean {
    return this.docs.length === 0;
  }

  get size(): number {
    return this.docs.length;
  }
}

class PreviewQueryDocSnapshot {
  constructor(
    public readonly id: string,
    public readonly ref: PreviewDocRef,
    private readonly payload: DocData
  ) {}

  get exists(): boolean {
    return true;
  }

  data(): DocData {
    return structuredClone(this.payload);
  }
}

class PreviewDocRef {
  constructor(
    private readonly store: Map<string, DocData>,
    public readonly id: string
  ) {}

  async get(): Promise<PreviewDocSnapshot> {
    return new PreviewDocSnapshot(this.id, this.store.get(this.id));
  }

  async set(data: DocData): Promise<void> {
    this.store.set(this.id, structuredClone(data));
  }

  async update(partial: DocData): Promise<void> {
    const existing = this.store.get(this.id);
    if (!existing) {
      throw new Error(`Document ${this.id} not found`);
    }
    this.store.set(this.id, { ...existing, ...structuredClone(partial) });
  }

  async delete(): Promise<void> {
    this.store.delete(this.id);
  }
}

class PreviewQuery {
  constructor(
    protected readonly store: Map<string, DocData>,
    protected readonly filters: WhereFilter[] = [],
    protected readonly maxResults?: number
  ) {}

  where(field: string, op: '==' | 'in', value: unknown): PreviewQuery {
    return new PreviewQuery(
      this.store,
      [...this.filters, { field, op, value }],
      this.maxResults
    );
  }

  limit(count: number): PreviewQuery {
    return new PreviewQuery(this.store, this.filters, count);
  }

  async get(): Promise<PreviewQuerySnapshot> {
    const results: PreviewQueryDocSnapshot[] = [];
    for (const [id, doc] of this.store.entries()) {
      const matches = this.filters.every((f) => {
        const val = doc[f.field];
        if (f.op === '==') return val === f.value;
        if (f.op === 'in' && Array.isArray(f.value)) return f.value.includes(val);
        return false;
      });
      if (matches) {
        results.push(
          new PreviewQueryDocSnapshot(id, new PreviewDocRef(this.store, id), doc)
        );
        if (this.maxResults !== undefined && results.length >= this.maxResults) {
          break;
        }
      }
    }
    return new PreviewQuerySnapshot(results);
  }
}

class PreviewCollectionRef extends PreviewQuery {
  constructor(store: Map<string, DocData>) {
    super(store);
  }

  doc(id: string): PreviewDocRef {
    return new PreviewDocRef(this.store, id);
  }
}

class PreviewBatch {
  private ops: Array<() => Promise<void>> = [];

  update(ref: PreviewDocRef, data: DocData): void {
    this.ops.push(() => ref.update(data));
  }

  async commit(): Promise<void> {
    await Promise.all(this.ops.map((fn) => fn()));
  }
}

export class PreviewFirestore {
  private collections = new Map<string, Map<string, DocData>>();

  collection(name: string): PreviewCollectionRef {
    let col = this.collections.get(name);
    if (!col) {
      col = new Map<string, DocData>();
      this.collections.set(name, col);
    }
    return new PreviewCollectionRef(col);
  }

  batch(): PreviewBatch {
    return new PreviewBatch();
  }
}

export const previewFirestore = new PreviewFirestore();
