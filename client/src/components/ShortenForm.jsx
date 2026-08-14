import { useState } from 'react';
import { shortenUrl } from '../api';

function ShortenForm({ onUrlCreated }) {
  const [longUrl, setLongUrl] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault(); // stop the browser's default full-page-reload form submit
    setError('');
    setResult(null);
    setLoading(true);

    try {
      const data = await shortenUrl(longUrl);
      setResult(data);
      setLongUrl('');
      onUrlCreated(); // tell the parent to refresh the list below
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="shorten-form">
      <form onSubmit={handleSubmit}>
        <input
          type="url"
          placeholder="Paste a long URL..."
          value={longUrl}
          onChange={(e) => setLongUrl(e.target.value)}
          required
        />
        <button type="submit" disabled={loading}>
          {loading ? 'Shortening...' : 'Shorten'}
        </button>
      </form>

      {error && <p className="error">{error}</p>}

      {result && (
        <div className="result">
          <a href={result.shortUrl} target="_blank" rel="noreferrer">
            {result.shortUrl}
          </a>
          <button onClick={() => navigator.clipboard.writeText(result.shortUrl)}>
            Copy
          </button>
        </div>
      )}
    </div>
  );
}

export default ShortenForm;