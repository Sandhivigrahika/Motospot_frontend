// Single source of truth for the backend URL.
// Override per build with EXPO_PUBLIC_API_URL (e.g. a staging server); defaults to production.
export const API_URL =
  process.env.EXPO_PUBLIC_API_URL ?? 'https://motospotbackend-production.up.railway.app';
