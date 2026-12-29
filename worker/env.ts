export interface Env {
  DB: D1Database;
  PHOTOS_BUCKET?: R2Bucket;
  APP_NAME?: string;
  FRONTEND_URL?: string;
  ALLOWED_ORIGINS?: string;
  ALLOW_REGISTRATION?: string;
  INVITE_CODE?: string;
  MAX_PHOTO_BYTES?: string;
  MAX_TOTAL_STORAGE_BYTES?: string;
  MAX_PHOTOS_PER_USER?: string;
  MAX_UPLOADS_PER_DAY?: string;
}
