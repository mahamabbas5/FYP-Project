// Module 8 helpers. Same convention as your teammates: swap localhost for your PC's IP on a real phone.
import { Alert, Platform } from 'react-native';
import { auth } from './firebaseConfig';

import { API_URL } from './config';
export { API_URL };

export const theme = {
  bg: '#FBF1EA', card: '#F3E7DE', ink: '#3A2E2A', muted: '#7A6F6A', accent: '#5C4A42', gold: '#8A6D3B', line: '#E4D6CB',
};
// Discovery shows only registered tailors. Set to true while developing if the backend has ALLOW_DEMO_VENDORS=true.
export const INCLUDE_DEMO_VENDORS = false;
export const CITY_CENTERS = {
  Islamabad: [33.6844, 73.0479], Rawalpindi: [33.5973, 73.0479], Lahore: [31.5204, 74.3587],
  Karachi: [24.8607, 67.0011], Faisalabad: [31.4504, 73.135],
};
export const CITIES = ['Islamabad', 'Rawalpindi', 'Lahore', 'Karachi', 'Faisalabad'];
export const GARMENTS = ['bridal', 'lehenga', 'shalwar kameez', 'gharara', 'abaya', 'western', 'alterations'];
export const SORTS = [
  { key: 'match', label: 'Best match' }, { key: 'distance', label: 'Distance' },
  { key: 'rating', label: 'Rating' }, { key: 'trust', label: 'Trust' }, { key: 'price', label: 'Price' },
];
export const badgeColor = (badge) =>
  ({ 'Elite Tailor': '#8A6D3B', 'Top Rated': '#2E7D5B', 'Rising Star': '#3B6EA8', Verified: '#7A6F6A', New: '#B0A29A' }[badge] || '#7A6F6A');
export const trustColor = (t) => (t >= 75 ? '#2E7D5B' : t >= 60 ? '#C77D00' : '#C0392B');

async function authHeaders() {
  const token = await auth.currentUser?.getIdToken();
  return { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) };
}
async function request(path, options = {}) {
  const res = await fetch(`${API_URL}${path}`, { ...options, headers: await authHeaders() });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

export async function uploadTailorPortfolioPhoto(imageUri, fileName, mimeType, imageFile) {
  const token = await auth.currentUser?.getIdToken();

  const formData = new FormData();

  if (Platform.OS === 'web' && imageFile) {
    formData.append('photo', imageFile, fileName);
  } else {
    formData.append('photo', {
      uri: imageUri,
      name: fileName,
      type: mimeType,
    });
  }

  const res = await fetch(`${API_URL}/api/tailor/portfolio-photos`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new Error(data.error || `Upload failed (${res.status})`);
  }

  return data;
}

const qs = (o) => Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== '')
  .map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');

const inc = INCLUDE_DEMO_VENDORS ? 'all' : undefined;
export const fetchVendors = (params) => request(`/api/vendors?${qs({ ...params, include: inc })}`);
export const fetchHeatmap = (city) => request(`/api/vendors/heatmap?${qs({ city, include: inc })}`);
export const fetchVendor = (id, garment) => request(`/api/vendors/${id}?${qs({ garment, include: inc })}`);
export const postReview = (id, body) => request(`/api/vendors/${id}/reviews`, { method: 'POST', body: JSON.stringify(body) });
export const postContact = (id, body) => request(`/api/vendors/${id}/contact`, { method: 'POST', body: JSON.stringify(body) });

// ---- tailor registration (Module 8) ----
export const SPECIALIZATIONS = GARMENTS;
export async function fetchMyTailor({ signal } = {}) {
  const res = await fetch(`${API_URL}/api/tailor/me`, {
    headers: await authHeaders(),
    signal,
  });

  if (res.status === 404) return null;

  const data = await res.json().catch(() => ({}));

  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);

  return data;
}

export const fetchTailorPortfolioPhotos = () =>
  request('/api/tailor/portfolio-photos');

export const saveTailorProfile = (body) => request('/api/tailor/profile', { method: 'PUT', body: JSON.stringify(body) });


export async function uploadTailorShopPhoto(imageUri, fileName, mimeType, imageFile) {
  const token = await auth.currentUser?.getIdToken();

  const formData = new FormData();

  if (Platform.OS === 'web' && imageFile) {
    formData.append('photo', imageFile, fileName);
  } else {
    formData.append('photo', {
      uri: imageUri,
      name: fileName,
      type: mimeType,
    });
  }

  const res = await fetch(`${API_URL}/api/tailor/shop-photo`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new Error(data.error || `Upload failed (${res.status})`);
  }

  return data;
}


export const fetchTailorRequests = () => request('/api/tailor/requests');
export const fetchTailorReviews = () => request('/api/tailor/reviews');
export const updateTailorRequest = (id, body) =>
  request(`/api/tailor/requests/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
  
// Alert.alert does nothing on Expo web, so use window.alert there.
export const notify = (title, message = '') => {
  if (Platform.OS === 'web') { window.alert(message ? `${title}\n${message}` : title); } else { Alert.alert(title, message); }
};
