// --- MẠNG WEBSOCKET ĐỒNG BỘ TÊN CHO ROTMGTHIEN V10 ---
const ROOM_ID = 'rotmgthien_v10';
const WS_URL = `wss://rotmgthien-ws.<tai-khoan-cua-ban>.workers.dev/?room=${ROOM_ID}`;
let ws = null, myWsId = '', wsSyncTimer = null, wsRetryMs = 1000;
const remotes = {};

function getPeopleCount() {
    return Math.min(MAX_ROOM_PEOPLE, 1 + Object.keys(remotes).length);
}
function updateOnlineHUD() {
    document.getElementById('hud-online').textContent = `● ${getPeopleCount()} / ${MAX_ROOM_PEOPLE}`;
}
function sendWs(payload) {
    if (ws && ws.readyState === 1) {
        try { ws.send(JSON.stringify(payload)); } catch (_) {}
    }
}

function connectWs() {
    if (ws && ws.readyState <= 1) return;
    ws = new WebSocket(WS_URL);

    ws.onopen = () => {
        wsRetryMs = 1000;
        sendWs({ t: 'join', n: myName, c: cfg });
        startWsSync();
    };

    ws.onmessage = (ev) => {
        let d;
        try { d = JSON.parse(ev.data); } catch (_) { return; }

        if (d.t === 'welcome') {
            myWsId = d.id || '';
            for (const k in remotes) delete remotes[k];
            for (const p of (d.players || [])) {
                if (p && p.id && p.id !== myWsId) upsertRemote(p);
            }
            updateOnlineHUD();
        } else if (d.t === 'state' && d.p && d.p.id && d.p.id !== myWsId) {
            upsertRemote(d.p);
            updateOnlineHUD();
        } else if (d.t === 'leave' && d.id) {
            delete remotes[d.id];
            updateOnlineHUD();
        }
    };

    ws.onclose = () => {
        setTimeout(connectWs, wsRetryMs);
        wsRetryMs = Math.min(8000, wsRetryMs * 1.5);
    };
    ws.onerror = () => {
        try { ws.close(); } catch (_) {}
    };
}

function upsertRemote(p) {
    const rnx = Math.max(0.05, Math.min(0.95, (p.nx ?? 500) / 1000));
    const rny = Math.max(0.66, Math.min(0.96, (p.ny ?? 780) / 1000));
    let rp = remotes[p.id];
    if (!rp) {
        if (Object.keys(remotes).length >= MAX_CONNS) return;
        remotes[p.id] = {
            id: p.id,
            name: p.name || 'Hành Giả',
            cfg: p.cfg || cfg,
            nx: rnx, ny: rny,
            tnx: rnx, tny: rny,
            med: !!p.med,
            walk: 0,
            chat: p.chat || '',
            medMins: p.mm || 0
        };
    } else {
        rp.name = p.name || rp.name;
        if (p.cfg) rp.cfg = p.cfg;
        rp.tnx = rnx;
        rp.tny = rny;
        rp.med = !!p.med;
        rp.medMins = p.mm || 0;
        if (p.chat && p.chat !== rp.chat) pushChatLine(rp.name, p.chat);
        rp.chat = p.chat || '';
    }
}

function startWsSync() {
    if (wsSyncTimer) return;
    wsSyncTimer = setInterval(() => {
        sendWs({
            t: 'move',
            nx: Math.round(myNX * 1000),
            ny: Math.round(myNY * 1000),
            med: isMed,
            mm: Math.floor(getEffectiveMedMinutes()),
            ch: chatMsg
        });
    }, 180);
}
