// ============================================================
//  Graffiti Gang — Quick Match WebSocket Server
//  Deploy on Render.com (free)
// ============================================================

const { WebSocketServer } = require('ws');
const http = require('http');

const PORT = process.env.PORT || 3000;

const server = http.createServer((req, res) => {
  // Health check for Render
  res.writeHead(200);
  res.end('Graffiti Gang Server OK');
});

const wss = new WebSocketServer({ server });

// Queue of players waiting for a match
let waitingPlayer = null;

function send(ws, obj) {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj));
}

wss.on('connection', (ws) => {
  ws._opponent = null;
  ws._role     = null;

  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }

    switch (msg.type) {

      // ── Player enters matchmaking queue ─────────────────
      case 'queue': {
        if (waitingPlayer && waitingPlayer.readyState === 1) {
          // Found a match!
          const host  = waitingPlayer;
          const guest = ws;

          host._opponent  = guest;
          guest._opponent = host;
          host._role      = 'host';
          guest._role     = 'guest';
          waitingPlayer   = null;

          send(host,  { type: 'game_start', role: 'host'  });
          send(guest, { type: 'game_start', role: 'guest' });
          console.log('[+] Match found! Game starting.');
        } else {
          // Put in queue and wait
          waitingPlayer = ws;
          send(ws, { type: 'waiting' });
          console.log('[~] Player waiting in queue…');
        }
        break;
      }

      // ── Relay inputs to opponent ─────────────────────────
      case 'input': {
        if (ws._opponent) send(ws._opponent, msg);
        break;
      }
    }
  });

  ws.on('close', () => {
    // If disconnected while in queue, clear queue
    if (waitingPlayer === ws) {
      waitingPlayer = null;
      console.log('[-] Waiting player disconnected');
    }
    // Notify opponent
    if (ws._opponent) {
      send(ws._opponent, { type: 'error', msg: 'Opponent disconnected' });
      ws._opponent._opponent = null;
      console.log('[-] Player disconnected, opponent notified');
    }
  });
});

server.listen(PORT, () => {
  console.log(`\n🎨  Graffiti Gang Quick Match server`);
  console.log(`    Port: ${PORT}\n`);
});