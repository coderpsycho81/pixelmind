import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Project, Snapshot } from '../domain/types';

export interface StoredImage {
  id: string;
  projectId: string;
  blob: Blob;
}

interface Schema extends DBSchema {
  projects: { key: string; value: Project };
  images: { key: string; value: StoredImage; indexes: { projectId: string } };
  thumbnails: { key: string; value: Blob };
  snapshots: { key: string; value: Snapshot; indexes: { projectId: string } };
}

let connection: Promise<IDBPDatabase<Schema>> | null = null;

export function database(): Promise<IDBPDatabase<Schema>> {
  connection ??= openDB<Schema>('pixelmind', 1, {
    upgrade(db) {
      db.createObjectStore('projects', { keyPath: 'id' });
      db.createObjectStore('images', { keyPath: 'id' }).createIndex('projectId', 'projectId');
      db.createObjectStore('thumbnails');
      db.createObjectStore('snapshots', { keyPath: 'id' }).createIndex('projectId', 'projectId');
    },
    blocking() {
      // Another tab wants to upgrade or delete the database: let go so it can.
      void connection?.then((db) => db.close());
      connection = null;
    },
    terminated() { connection = null; },
  }).catch((error: unknown) => { connection = null; throw error; });
  return connection;
}
