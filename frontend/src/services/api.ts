export interface HealthStatus {
  status: string;
  service: string;
  version: string;
  timestamp: string;
}

export type BackendConnectionState = 'checking' | 'connected' | 'disconnected';

/**
 * Fetch health status from FastAPI backend /api/health.
 * Handles network errors and timeouts gracefully without throwing.
 */
export async function checkBackendHealth(): Promise<HealthStatus | null> {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3000);

    const response = await fetch('/api/health', {
      method: 'GET',
      headers: {
        Accept: 'application/json',
      },
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      return null;
    }

    const data = (await response.json()) as HealthStatus;
    if (data && data.status === 'ok') {
      return data;
    }
    return null;
  } catch {
    return null;
  }
}
