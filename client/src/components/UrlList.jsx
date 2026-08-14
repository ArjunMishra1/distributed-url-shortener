import { useEffect, useState } from 'react';
import { fetchUrls } from '../api';

function UrlList({ refreshTrigger }) {
  const [urls, setUrls] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
  loadUrls(); // fetch immediately on mount / when refreshTrigger changes

  const intervalId = setInterval(loadUrls, 1000); // then poll every 1 second

  return () => clearInterval(intervalId); // cleanup when component unmounts or effect re-runs
}, [refreshTrigger]);

  async function loadUrls() {
    setLoading(true);
    try {
      const data = await fetchUrls();
      setUrls(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  if (loading) return <p>Loading...</p>;
  if (urls.length === 0) return <p>No URLs shortened yet.</p>;

  return (
    <table className="url-table">
      <thead>
        <tr>
          <th>Short Code</th>
          <th>Original URL</th>
          <th>Clicks</th>
          <th>Created</th>
        </tr>
      </thead>
      <tbody>
        {urls.map((url) => (
          <tr key={url._id}>
            <td>
              <a href={`http://localhost:5000/${url.shortCode}`} target="_blank" rel="noreferrer">
                {url.shortCode}
              </a>
            </td>
            <td className="long-url">{url.longUrl}</td>
            <td>{url.clickCount}</td>
            <td>{new Date(url.createdAt).toLocaleString()}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default UrlList;