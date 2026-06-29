// ============================================================
//  Graffiti Gang — WebSocket Game Server
//  Run: node server.js
// ============================================================

const { WebSocketServer } = require('ws');
const http = require('http');
const fs   = require('fs');
const path = require('path');

const PORT = 3000;

// ── Serve index.html over HTTP ───────────────────────────────
const server = http.createServer((req, res) => {
  const file = path.join(__dirname, 'index.html');
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); res.end('index.html not found'); return; }
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end(data);
  });
});

// ── WebSocket relay ─────────────────────────────────────────
const wss = new WebSocketServer({ server });

// rooms: { CODE -> { host: ws, guest: ws|null } }
const rooms = new Map();

function genCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  let code = '';
  for (let i = 0; i < 4; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return rooms.has(code) ? genCode() : code;   // ensure unique
}

function send(ws, obj) {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj));
}

wss.on('connection', (ws) => {
  ws._room = null;
  ws._role = null;

  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }

    switch (msg.type) {

      // ── HOST creates a room ──────────────────────────────
      case 'host': {
        const code = genCode();
        rooms.set(code, { host: ws, guest: null });
        ws._room = code;
        ws._role = 'host';
        send(ws, { type: 'room_created', code });
        console.log(`[+] Room ${code} created`);
        break;
      }

      // ── GUEST joins a room ───────────────────────────────
      case 'join': {
        const code = (msg.code || '').toUpperCase();
        const room = rooms.get(code);
        if (!room)         { send(ws, { type:'error', msg:'Room not found' }); break; }
        if (room.guest)    { send(ws, { type:'error', msg:'Room is full'   }); break; }

        room.guest = ws;
        ws._room  = code;
        ws._role  = 'guest';

        // Notify both players → game starts
        send(room.host,  { type: 'game_start', role: 'host'  });
        send(room.guest, { type: 'game_start', role: 'guest' });
        console.log(`[+] Room ${code} started`);
        break;
      }

      // ── RELAY inputs to the other player ────────────────
      case 'input': {
        const room = rooms.get(ws._room);
        if (!room) break;
        const other = ws._role === 'host' ? room.guest : room.host;
        send(other, msg);   // forward as-is
        break;
      }
    }
  });

  ws.on('close', () => {
    const code = ws._room;
    if (!code) return;
    const room = rooms.get(code);
    if (!room) return;

    // Notify the remaining player
    const other = ws._role === 'host' ? room.guest : room.host;
    send(other, { type: 'error', msg: 'Opponent disconnected' });
    rooms.delete(code);
    console.log(`[-] Room ${code} closed`);
  });
});

server.listen(PORT, () => {
  console.log(`\n🎨  Graffiti Gang server running`);
  console.log(`    Game  → http://localhost:${PORT}`);
  console.log(`    WS    → ws://localhost:${PORT}\n`);
});
