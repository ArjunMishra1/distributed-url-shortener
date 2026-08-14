const API_BASE_URL = 'http://localhost:5000';

export async function shortenUrl(longUrl) {
  const response = await fetch(`${API_BASE_URL}/api/shorten`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ longUrl }),
  });

  const data = await response.json();

  if (!response.ok) {
    // Throwing here lets the calling component catch a single error type,
    // whether it's a 400 (bad URL), 429 (rate limited), or 500.
    throw new Error(data.error || 'Something went wrong');
  }

  return data;
}

export async function fetchUrls() {
  const response = await fetch(`${API_BASE_URL}/api/urls`);
  if (!response.ok) {
    throw new Error('Failed to fetch URLs');
  }
  return response.json();
}