export interface MaintenanceSettings {
  maintenance_mode: boolean;
  maintenance_title: string;
  maintenance_message: string;
  maintenance_eta: string;
}

export const DEFAULT_MAINTENANCE_SETTINGS: MaintenanceSettings = {
  maintenance_mode: false,
  maintenance_title: 'We’ll Be Right Back',
  maintenance_message:
    'We are currently performing scheduled updates to bring you a better संRACHNA experience. Please check back shortly.',
  maintenance_eta: '',
};

export function parseMaintenanceSettings(row: unknown): MaintenanceSettings {
  if (!row || typeof row !== 'object') {
    return { ...DEFAULT_MAINTENANCE_SETTINGS };
  }
  const record = row as Record<string, unknown>;
  return {
    maintenance_mode: record.maintenance_mode === true,
    maintenance_title:
      typeof record.maintenance_title === 'string' && record.maintenance_title.trim()
        ? record.maintenance_title.trim()
        : DEFAULT_MAINTENANCE_SETTINGS.maintenance_title,
    maintenance_message:
      typeof record.maintenance_message === 'string' && record.maintenance_message.trim()
        ? record.maintenance_message.trim()
        : DEFAULT_MAINTENANCE_SETTINGS.maintenance_message,
    maintenance_eta:
      typeof record.maintenance_eta === 'string' ? record.maintenance_eta.trim() : '',
  };
}

export function isMissingColumnError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = 'code' in error ? String((error as { code?: unknown }).code) : '';
  const message = 'message' in error ? String((error as { message?: unknown }).message) : '';
  return (
    code === '42703' ||
    code === 'PGRST204' ||
    /column .* does not exist|could not find the .* column|schema cache/i.test(message)
  );
}

export function isMissingTableError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = 'code' in error ? String((error as { code?: unknown }).code) : '';
  const message = 'message' in error ? String((error as { message?: unknown }).message) : '';
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    /relation .* does not exist|could not find the table/i.test(message)
  );
}

export function isPermissionDeniedError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = 'code' in error ? String((error as { code?: unknown }).code) : '';
  const message = 'message' in error ? String((error as { message?: unknown }).message) : '';
  return code === '42501' || /row-level security|permission denied|rls/i.test(message);
}
