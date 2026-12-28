export type StorageProblem = 'quota' | 'unavailable' | 'unknown';

export class StorageError extends Error {
  constructor(readonly problem: StorageProblem, message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'StorageError';
  }
}

/** Turns browser storage exceptions into something a person can act on. */
export function toStorageError(error: unknown): StorageError {
  if (error instanceof StorageError) return error;
  const name = error instanceof Error || (typeof DOMException !== 'undefined' && error instanceof DOMException) ? error.name : '';
  if (name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED') {
    return new StorageError('quota', 'This browser has no storage space left for PIXELMIND. Export and delete a project to free some.', { cause: error });
  }
  if (name === 'SecurityError' || name === 'InvalidStateError' || name === 'UnknownError') {
    return new StorageError('unavailable', 'This browser is blocking local storage, which can happen in private windows. Work will not be kept after you close the tab.', { cause: error });
  }
  return new StorageError('unknown', 'The browser could not read or write local project data.', { cause: error });
}
