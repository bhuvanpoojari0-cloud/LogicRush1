export interface HealthResponse {
  status: string;
  app: string;
  version: string;
  environment: string;
  timestamp: string;
  database_configured: boolean;
  gemini_configured: boolean;
}

export interface GeminiKeySlotStatus {
  slot: string;
  configured: boolean;
}

export interface SystemConfigStatusResponse {
  app: string;
  environment: string;
  database_configured: boolean;
  gemini_model: string;
  gemini_configured: boolean;
  configured_keys_count: number;
  total_key_slots: number;
  gemini_keys: GeminiKeySlotStatus[];
  retry_attempts_per_key: number;
  fallback_policy: string;
}
