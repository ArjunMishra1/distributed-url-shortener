import { useState } from 'react';
import ShortenForm from './components/ShortenForm';
import UrlList from './components/UrlList';
import './App.css';

function App() {
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  function handleUrlCreated() {
    setRefreshTrigger((prev) => prev + 1); // just needs to change value to trigger useEffect
  }

  return (
    <div className="app">
      <h1>URL Shortener</h1>
      <ShortenForm onUrlCreated={handleUrlCreated} />
      <h2>Your URLs</h2>
      <UrlList refreshTrigger={refreshTrigger} />
    </div>
  );
}

export default App;