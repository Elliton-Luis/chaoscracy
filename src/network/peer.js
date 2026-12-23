// Camada P2P sobre WebRTC DataChannel usando PeerJS.
// Mantém dois canais por conexão: "state" (sem retransmissão) e "events" (confiável).
// Independente de Three.js e preparado para suportar múltiplos clientes no futuro.

import Peer from 'peerjs';
import { NETWORK } from '../config.js';
import { CHANNELS, generateRoomCode, parseRoomCode } from './protocol.js';

const JOIN_TIMEOUT_MS = 12000;

export class PeerNetwork {
  constructor() {
    this._pendingJoin = null;
    this.peer = null;
    this.isHost = false;
    this.roomCode = null;
    this.localPeerId = null;

    // Map<remotePeerId, { stateConn, eventsConn, ready }>
    this.connections = new Map();

    // Callbacks registrados pelo game.js
    this.onReady = null;
    this.onPeerConnected = null;
    this.onPeerDisconnected = null;
    this.onStateMessage = null;
    this.onEventMessage = null;
    this.onError = null;
  }

  createRoom(mode = 'democracy') {
    this.disconnect();
    this.isHost = true;
    this.roomCode = generateRoomCode(mode, NETWORK.CODE_LENGTH);
    const peerId = NETWORK.ROOM_PREFIX + this.roomCode;

    return new Promise((resolve, reject) => {
      let settled = false;
      this.peer = new Peer(peerId, {
        config: { iceServers: NETWORK.ICE_SERVERS },
      });

      this.peer.on('open', (id) => {
        this.localPeerId = id;
        if (!settled) {
          settled = true;
          resolve({ roomCode: this.roomCode, peerId: id, mode });
        }
        if (this.onReady) this.onReady({ isHost: true, roomCode: this.roomCode, peerId: id });
      });

      this.peer.on('connection', (conn) => {
        this._registerConnection(conn);
      });

      this.peer.on('error', (err) => {
        if (!settled) {
          settled = true;
          reject(err);
        }
        if (this.onError) this.onError(err);
      });
    });
  }

  async joinRoom(rawCode) {
    const { code, mode } = parseRoomCode(rawCode, NETWORK.CODE_LENGTH);
    this.disconnect();
    this.isHost = false;
    this.roomCode = code;

    return new Promise((resolve, reject) => {
      const peer = new Peer(undefined, {
        config: { iceServers: NETWORK.ICE_SERVERS },
      });
      this.peer = peer;

      this._trackPendingJoin({
        reject,
        succeed: (hostPeerId) => resolve({ roomCode: code, peerId: this.localPeerId, hostPeerId, mode }),
      });

      peer.on('open', (id) => {
        if (this.peer !== peer || !this._pendingJoin) return;
        this.localPeerId = id;
        this._openHostChannels(NETWORK.ROOM_PREFIX + code);
      });

      peer.on('error', (err) => {
        if (this.peer === peer) this._reportError(err);
      });
    });
  }

  // Um prazo só para a entrada inteira, da abertura do Peer até os dois canais.
  _trackPendingJoin({ succeed, reject }) {
    const timeout = setTimeout(() => {
      this._pendingJoin?.fail(new Error('Tempo esgotado ao conectar na sala. Verifique o código ou a rede (NAT/TURN).'));
    }, JOIN_TIMEOUT_MS);
    const end = () => {
      clearTimeout(timeout);
      this._pendingJoin = null;
    };
    this._pendingJoin = {
      cancel: end,
      fail: (err) => {
        end();
        reject(err);
      },
      succeed: (hostPeerId) => {
        end();
        succeed(hostPeerId);
      },
    };
  }

  // state: sem retransmissão (como UDP); events: confiável e ordenado, para o combate.
  _openHostChannels(hostPeerId) {
    for (const [label, reliable] of [[CHANNELS.STATE, false], [CHANNELS.EVENTS, true]]) {
      this._registerConnection(this.peer.connect(hostPeerId, { label, reliable, serialization: 'json' }));
    }
  }

  // Durante a entrada, o erro segue só pela promessa; depois dela, só por onError.
  _reportError(err) {
    if (this._pendingJoin) this._pendingJoin.fail(err);
    else if (this.onError) this.onError(err);
  }

  _registerConnection(conn) {
    const remoteId = conn.peer;
    if (!this.connections.has(remoteId)) {
      this.connections.set(remoteId, {
        stateConn: null,
        eventsConn: null,
        ready: false,
      });
    }

    const entry = this.connections.get(remoteId);
    const isState = conn.label === CHANNELS.STATE;

    if (isState) {
      entry.stateConn = conn;
    } else {
      entry.eventsConn = conn;
    }

    // Uma tentativa anterior com o mesmo host não pode mexer na conexão atual.
    const isCurrent = () => this.connections.get(remoteId) === entry;

    conn.on('open', () => {
      if (!isCurrent()) return;
      if (entry.stateConn?.open && entry.eventsConn?.open && !entry.ready) {
        entry.ready = true;
        this._pendingJoin?.succeed(remoteId);
        if (this.onPeerConnected) this.onPeerConnected(remoteId);
      }
    });

    conn.on('data', (data) => {
      if (isState) {
        if (this.onStateMessage) this.onStateMessage(remoteId, data);
      } else {
        if (this.onEventMessage) this.onEventMessage(remoteId, data);
      }
    });

    const handleClose = () => {
      if (!isCurrent()) return;
      const wasReady = entry.ready;
      this.connections.delete(remoteId);
      try { entry.stateConn?.close(); } catch (_) {}
      try { entry.eventsConn?.close(); } catch (_) {}
      if (wasReady && this.onPeerDisconnected) {
        this.onPeerDisconnected(remoteId);
      }
    };

    conn.on('close', handleClose);
    conn.on('error', (err) => {
      if (isCurrent()) this._reportError(err);
    });
  }

  sendState(targetPeerId, message) {
    const entry = this.connections.get(targetPeerId);
    if (entry?.stateConn?.open) {
      entry.stateConn.send(message);
    }
  }

  sendEvent(targetPeerId, message) {
    const entry = this.connections.get(targetPeerId);
    if (entry?.eventsConn?.open) {
      entry.eventsConn.send(message);
    }
  }

  broadcastState(message, excludePeerId = null) {
    for (const [peerId, entry] of this.connections.entries()) {
      if (peerId !== excludePeerId && entry.stateConn?.open) {
        entry.stateConn.send(message);
      }
    }
  }

  broadcastEvent(message, excludePeerId = null) {
    for (const [peerId, entry] of this.connections.entries()) {
      if (peerId !== excludePeerId && entry.eventsConn?.open) {
        entry.eventsConn.send(message);
      }
    }
  }

  hasConnectedPeers() {
    for (const entry of this.connections.values()) {
      if (entry.ready) return true;
    }
    return false;
  }

  disconnect() {
    // A tentativa abandonada nunca termina: assim ela não age no lugar da nova.
    this._pendingJoin?.cancel();
    for (const entry of this.connections.values()) {
      try { entry.stateConn?.close(); } catch (_) {}
      try { entry.eventsConn?.close(); } catch (_) {}
    }
    this.connections.clear();
    if (this.peer) {
      try { this.peer.destroy(); } catch (_) {}
      this.peer = null;
    }
    this.roomCode = null;
    this.localPeerId = null;
  }
}
