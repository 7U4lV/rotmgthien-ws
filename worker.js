export class RoomDO {
  constructor(state, env) {
    this.state = state;
    this.env = env;
  }

  async fetch(request) {
    if (request.headers.get("Upgrade") !== "websocket") {
      return new Response("OK - rotmgthien WebSocket endpoint", { status: 200 });
    }

    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];

    this.state.acceptWebSocket(server);

    const id = crypto.randomUUID().slice(0, 8);
    const me = {
      id,
      name: "Hành Giả",
      cfg: null,
      nx: 500,
      ny: 780,
      med: false,
      mm: 0
    };
    server.serializeAttachment(me);

    const snapshot = [];
    for (const sock of this.state.getWebSockets()) {
      if (sock !== server) {
        const p = sock.deserializeAttachment();
        if (p) snapshot.push(p);
      }
    }

    server.send(JSON.stringify({ t: "welcome", id, players: snapshot }));
    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketMessage(ws, raw) {
    const me = ws.deserializeAttachment();
    if (!me) return;

    let d;
    try {
      d = JSON.parse(typeof raw === "string" ? raw : new TextDecoder().decode(raw));
    } catch {
      return;
    }

    if (d.t === "join") {
      me.name = String(d.n || "Hành Giả").slice(0, 14);
      me.cfg = d.c || null;
      ws.serializeAttachment(me);
      this.broadcast({ t: "state", p: me }, ws);
    } else if (d.t === "move") {
      me.nx = Number.isFinite(Number(d.nx)) ? Number(d.nx) : 500;
      me.ny = Number.isFinite(Number(d.ny)) ? Number(d.ny) : 780;
      me.med = !!d.med;
      me.mm = Number.isFinite(Number(d.mm)) ? Number(d.mm) : 0;
      ws.serializeAttachment(me);
      this.broadcast({ t: "state", p: me }, ws);
    } else if (d.t === "namaste") {
      if (!me.med) {
        this.broadcast({ t: "namaste", id: me.id }, ws);
      }
    }
  }

  webSocketClose(ws) {
    const me = ws.deserializeAttachment();
    if (me) {
      this.broadcast({ t: "leave", id: me.id }, ws);
    }
    try {
      ws.close();
    } catch {}
  }

  webSocketError(ws) {
    this.webSocketClose(ws);
  }

  broadcast(obj, exceptWs) {
    const msg = JSON.stringify(obj);
    for (const sock of this.state.getWebSockets()) {
      if (sock !== exceptWs) {
        try {
          sock.send(msg);
        } catch {}
      }
    }
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const room = url.searchParams.get("room") || "rotmgthien_v10";
    const id = env.ROOM_DO.idFromName(room);
    return env.ROOM_DO.get(id).fetch(request);
  }
};
