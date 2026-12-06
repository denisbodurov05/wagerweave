import { createRoot } from 'react-dom/client';
import { App } from './App';
import { gameFromSearch, games } from './data';
import './styles.css';

const gameId = gameFromSearch(window.location.search);
const root = document.getElementById('root');

if (root) {
  document.title = `${games[gameId].name} Mathematics | Wagerweave`;
  createRoot(root).render(<App gameId={gameId} />);
}
