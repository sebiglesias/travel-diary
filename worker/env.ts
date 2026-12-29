export interface Env {
  DB: D1Database;
  PHOTOS_BUCKET?: R2Bucket;
  APP_NAME?: string;
  FRONTEND_URL?: string;
  ALLOWED_ORIGINS?: string;
  ALLOW_REGISTRATION?: string;
  MAX_PHOTO_BYTES?: string;
}
