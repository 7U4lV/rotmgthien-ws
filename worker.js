const DEFAULT_ROOM = "rotmgthien_v10";
const MAX_ROOM_PEOPLE = 20;

export class RoomDO {
  constructor(state, env) {
    this.state = state;
    this.env = env;
  }

  async fetch(request) {
    if (request.headers.get("Upgrade") !== "websocket") {
      return new Response("OK - rotmgthien WebSocket endpoint", { status: 200 });
    }

    const activeSockets = this.state.getWebSockets();
    if (activeSockets.length >= MAX_ROOM_PEOPLE) {
      return new Response("Room full (20/20)", { status: 429 });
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
    for (const sock of activeSockets) {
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
      me.name = String(d.n || "Hành Giả").trim().slice(0, 14) || "Hành Giả";
      const rawCfg = d.c && typeof d.c === "object" ? d.c : {};
      me.cfg = {
        gender: rawCfg.gender === "female" ? "female" : "male",
        skin: typeof rawCfg.skin === "string" ? rawCfg.skin.slice(0, 16) : "#f4b084",
        hairStyle: Number.isFinite(Number(rawCfg.hairStyle))
          ? Math.max(0, Math.min(4, Math.floor(Number(rawCfg.hairStyle))))
          : 1,
        outfitId: Number.isFinite(Number(rawCfg.outfitId))
          ? Math.max(0, Math.min(3, Math.floor(Number(rawCfg.outfitId))))
          : 0
      };
      ws.serializeAttachment(me);
      this.broadcast({ t: "state", p: me }, ws);
    } else if (d.t === "move") {
      const nx = Number(d.nx);
      const ny = Number(d.ny);
      const mm = Number(d.mm);

      me.nx = Number.isFinite(nx) ? Math.max(50, Math.min(950, Math.round(nx))) : 500;
      me.ny = Number.isFinite(ny) ? Math.max(660, Math.min(960, Math.round(ny))) : 780;
      me.med = !!d.med;
      me.mm = Number.isFinite(mm) ? Math.max(0, Math.floor(mm)) : 0;

      ws.serializeAttachment(me);
      this.broadcast({ t: "state", p: me }, ws);
    } else if (d.t === "namaste") {
      if (!me.med) {
        const to = typeof d.to === "string" ? d.to.slice(0, 16) : "";
        this.broadcast({ t: "namaste", id: me.id, to }, ws);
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
    const room = (url.searchParams.get("room") || DEFAULT_ROOM).slice(0, 40);
    const id = env.ROOM_DO.idFromName(room);
    return env.ROOM_DO.get(id).fetch(request);
  }
};
