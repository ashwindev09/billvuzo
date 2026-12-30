export function parseFirestoreDate(date: unknown): Date {
  if (!date) return new Date(0);

  if (date instanceof Date) {
    return Number.isNaN(date.getTime()) ? new Date(0) : date;
  }

  if (typeof date === 'object' && date !== null) {
    const maybeTs = date as { toDate?: () => Date; seconds?: number; nanoseconds?: number };
    if (typeof maybeTs.toDate === 'function') {
      try {
        const d = maybeTs.toDate();
        if (d instanceof Date && !Number.isNaN(d.getTime())) return d;
      } catch {
        // fall through
      }
    }
    if (typeof maybeTs.seconds === 'number' && Number.isFinite(maybeTs.seconds)) {
      const ms =
        maybeTs.seconds * 1000 +
        (typeof maybeTs.nanoseconds === 'number' ? Math.floor(maybeTs.nanoseconds / 1e6) : 0);
      return new Date(ms);
    }
  }

  if (typeof date === 'string') {
    // Parse date-only strings (YYYY-MM-DD) in local time to prevent UTC midnight shift
    const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date.trim());
    if (dateOnly) {
      const y = Number(dateOnly[1]);
      const m = Number(dateOnly[2]) - 1;
      const d = Number(dateOnly[3]);
      return new Date(y, m, d);
    }
    const parsed = new Date(date);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed;
    }
  }

  if (typeof date === 'number' && Number.isFinite(date)) {
    const parsed = new Date(date);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed;
    }
  }

  return new Date(0);
}
