(function (root) {
  "use strict";

  const CHANNEL_LABEL = "aya-raknet-v5";
  const CHUNK_MAGIC = 0x43445941; // "AYDC" in little endian
  const CHUNK_HEADER_BYTES = 16;
  const CHUNK_PAYLOAD_BYTES = 48 * 1024;
  const MAX_MESSAGE_BYTES = 64 * 1024 * 1024;
  const MAX_REASSEMBLY_BYTES = 96 * 1024 * 1024;
  const MAX_BUFFERED_BYTES = 32 * 1024 * 1024;
  const RESUME_BUFFERED_BYTES = 2 * 1024 * 1024;

  let configuration = null;
  let signalingSocket = null;
  let signalingPromise = null;
  let localPeerId = "";
  let engineHandle = 0;
  let engineRole = "";
  let engineModule = null;
  let nextConnectionId = 1;
  let nextMessageId = 1;
  const peers = new Map();
  const peerIds = new Map();
  const orphanIce = new Map();
  const pendingEngineEvents = [];

  const normalizedBytes = value => {
    if (value instanceof Uint8Array)
      return value;
    if (value instanceof ArrayBuffer)
      return new Uint8Array(value);
    if (ArrayBuffer.isView(value))
      return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
    return null;
  };

  const moduleForRole = () => engineModule ||
    (engineRole === "host" ? root.ayaServerModule : root.ayaPlayerModule) || null;

  const dispatchEngine = (type, connectionId, bytes) => {
    const module = moduleForRole();
    const callbackName = type === "open"
      ? "_aya_webrtc_transport_open"
      : type === "close"
        ? "_aya_webrtc_transport_close"
        : "_aya_webrtc_transport_message";
    const callback = module?.[callbackName];
    if (!engineHandle || typeof callback !== "function") {
      pendingEngineEvents.push({ type, connectionId, bytes: bytes ? bytes.slice() : null });
      return;
    }

    if (type !== "message") {
      callback(engineHandle, connectionId);
      return;
    }

    if (typeof module._aya_webrtc_allocate !== "function" || typeof module._aya_webrtc_free !== "function")
      throw new Error("Aya WebRTC packet allocation exports are unavailable.");
    const pointer = module._aya_webrtc_allocate(bytes.byteLength);
    if (!pointer)
      throw new Error("Aya WebRTC could not allocate an incoming packet buffer.");
    try {
      // module.HEAPU8 is refreshed lazily after another thread grows the
      // memory, and the new packet can lie past its end
      const memory = module.wasmMemory;
      const heap = memory && module.HEAPU8.buffer !== memory.buffer ? new Uint8Array(memory.buffer) : module.HEAPU8;
      heap.set(bytes, pointer);
      callback(engineHandle, connectionId, pointer, bytes.byteLength);
    } finally {
      module._aya_webrtc_free(pointer);
    }
  };

  const flushEngineEvents = () => {
    if (!engineHandle || !moduleForRole())
      return;
    const events = pendingEngineEvents.splice(0);
    for (const event of events)
      dispatchEngine(event.type, event.connectionId, event.bytes);
  };

  const sendSignal = message => {
    if (signalingSocket?.readyState !== WebSocket.OPEN)
      return false;
    signalingSocket.send(JSON.stringify(message));
    return true;
  };

  const closePeer = (peer, notifyEngine) => {
    if (!peer || peer.closed)
      return;
    peer.closed = true;
    peer.outbox.length = 0;
    peer.outboxBytes = 0;
    peer.fragments.clear();
    peer.fragmentBytes = 0;
    clearTimeout(peer.disconnectTimer);
    try { peer.channel?.close(); } catch (_) {}
    try { peer.connection.close(); } catch (_) {}
    peers.delete(peer.connectionId);
    peerIds.delete(peer.peerId);
    if (notifyEngine)
      dispatchEngine("close", peer.connectionId);
  };

  const flushPeer = peer => {
    const channel = peer.channel;
    if (!channel || channel.readyState !== "open" || peer.flushing)
      return;
    peer.flushing = true;
    try {
      while (peer.outbox.length && channel.bufferedAmount < MAX_BUFFERED_BYTES) {
        const frame = peer.outbox.shift();
        peer.outboxBytes -= frame.byteLength;
        channel.send(frame);
      }
    } catch (error) {
      console.error("Aya WebRTC failed to send a packet", error);
      closePeer(peer, true);
    } finally {
      peer.flushing = false;
    }
  };

  const queueFrame = (peer, frame) => {
    if (peer.closed || peer.outboxBytes + frame.byteLength > MAX_BUFFERED_BYTES)
      return false;
    peer.outbox.push(frame);
    peer.outboxBytes += frame.byteLength;
    flushPeer(peer);
    return true;
  };

  const queueMessage = (peer, bytes) => {
    if (bytes.byteLength <= CHUNK_PAYLOAD_BYTES)
      return queueFrame(peer, bytes.slice().buffer);
    if (bytes.byteLength > MAX_MESSAGE_BYTES)
      return false;

    const chunkCount = Math.ceil(bytes.byteLength / CHUNK_PAYLOAD_BYTES);
    if (peer.outboxBytes + bytes.byteLength + chunkCount * CHUNK_HEADER_BYTES > MAX_BUFFERED_BYTES)
      return false;

    const messageId = nextMessageId++ >>> 0 || ++nextMessageId;
    for (let offset = 0; offset < bytes.byteLength; offset += CHUNK_PAYLOAD_BYTES) {
      const length = Math.min(CHUNK_PAYLOAD_BYTES, bytes.byteLength - offset);
      const frame = new Uint8Array(CHUNK_HEADER_BYTES + length);
      const view = new DataView(frame.buffer);
      view.setUint32(0, CHUNK_MAGIC, true);
      view.setUint32(4, messageId, true);
      view.setUint32(8, bytes.byteLength, true);
      view.setUint32(12, offset, true);
      frame.set(bytes.subarray(offset, offset + length), CHUNK_HEADER_BYTES);
      if (!queueFrame(peer, frame.buffer))
        return false;
    }
    return true;
  };

  const receiveFrame = (peer, value) => {
    const bytes = normalizedBytes(value);
    if (!bytes || !bytes.byteLength)
      return;
    if (bytes.byteLength < CHUNK_HEADER_BYTES || new DataView(bytes.buffer, bytes.byteOffset, 4).getUint32(0, true) !== CHUNK_MAGIC) {
      dispatchEngine("message", peer.connectionId, bytes);
      return;
    }

    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const messageId = view.getUint32(4, true);
    const total = view.getUint32(8, true);
    const offset = view.getUint32(12, true);
    const payload = bytes.subarray(CHUNK_HEADER_BYTES);
    if (!messageId || !total || total > MAX_MESSAGE_BYTES || offset + payload.byteLength > total) {
      closePeer(peer, true);
      return;
    }

    let fragment = peer.fragments.get(messageId);
    if (!fragment) {
      if (peer.fragments.size >= 4 || peer.fragmentBytes + total > MAX_REASSEMBLY_BYTES) {
        closePeer(peer, true);
        return;
      }
      fragment = { bytes: new Uint8Array(total), received: 0, offsets: new Set() };
      peer.fragments.set(messageId, fragment);
      peer.fragmentBytes += total;
    }
    if (fragment.bytes.byteLength !== total || fragment.offsets.has(offset))
      return;
    fragment.offsets.add(offset);
    fragment.bytes.set(payload, offset);
    fragment.received += payload.byteLength;
    if (fragment.received === total) {
      peer.fragments.delete(messageId);
      peer.fragmentBytes -= total;
      dispatchEngine("message", peer.connectionId, fragment.bytes);
    }
  };

  const bindChannel = (peer, channel) => {
    peer.channel = channel;
    channel.binaryType = "arraybuffer";
    channel.bufferedAmountLowThreshold = RESUME_BUFFERED_BYTES;
    channel.addEventListener("open", () => {
      dispatchEngine("open", peer.connectionId);
      flushPeer(peer);
    });
    channel.addEventListener("message", event => receiveFrame(peer, event.data));
    channel.addEventListener("bufferedamountlow", () => flushPeer(peer));
    channel.addEventListener("close", () => closePeer(peer, true));
    channel.addEventListener("error", () => closePeer(peer, true));
  };

  const createPeer = (peerId, offerer) => {
    const existingId = peerIds.get(peerId);
    if (existingId)
      closePeer(peers.get(existingId), false);

    const connectionId = nextConnectionId++;
    const connection = new RTCPeerConnection({ iceServers: configuration?.iceServers || [] });
    const peer = {
      peerId,
      connectionId,
      connection,
      channel: null,
      outbox: [],
      outboxBytes: 0,
      fragments: new Map(),
      fragmentBytes: 0,
      pendingIce: orphanIce.get(peerId) || [],
      flushing: false,
      closed: false,
      disconnectTimer: 0
    };
    orphanIce.delete(peerId);
    peers.set(connectionId, peer);
    peerIds.set(peerId, connectionId);

    connection.addEventListener("icecandidate", event => {
      if (event.candidate)
        sendSignal({ type: "ice", target: peerId, candidate: event.candidate.toJSON() });
    });
    connection.addEventListener("connectionstatechange", () => {
      clearTimeout(peer.disconnectTimer);
      peer.disconnectTimer = 0;
      if (["failed", "closed"].includes(connection.connectionState)) {
        closePeer(peer, true);
      } else if (connection.connectionState === "disconnected") {
        peer.disconnectTimer = setTimeout(() => {
          if (connection.connectionState === "disconnected")
            closePeer(peer, true);
        }, 10000);
      }
    });
    if (offerer) {
      bindChannel(peer, connection.createDataChannel(CHANNEL_LABEL, { ordered: true }));
    } else {
      connection.addEventListener("datachannel", event => {
        if (event.channel.label !== CHANNEL_LABEL) {
          event.channel.close();
          return;
        }
        bindChannel(peer, event.channel);
      }, { once: true });
    }
    return peer;
  };

  const applyPendingIce = async peer => {
    const candidates = peer.pendingIce.splice(0);
    for (const candidate of candidates)
      await peer.connection.addIceCandidate(candidate);
  };

  const offerPeer = async peerId => {
    const peer = createPeer(peerId, true);
    const offer = await peer.connection.createOffer();
    await peer.connection.setLocalDescription(offer);
    sendSignal({ type: "offer", target: peerId, sdp: peer.connection.localDescription.toJSON() });
  };

  const handleSignal = async message => {
    switch (message.type) {
    case "welcome":
      localPeerId = message.peerId || "";
      if (configuration.role === "host") {
        for (const remote of message.peers || [])
          await offerPeer(remote.peerId);
      }
      break;
    case "peer-joined":
      if (configuration.role === "host")
        await offerPeer(message.peerId);
      break;
    case "peer-left": {
      const connectionId = peerIds.get(message.peerId);
      if (connectionId)
        closePeer(peers.get(connectionId), true);
      break;
    }
    case "host-left":
      for (const peer of [...peers.values()])
        closePeer(peer, true);
      break;
    case "offer": {
      if (configuration.role !== "guest")
        break;
      const peer = createPeer(message.fromPeer, false);
      await peer.connection.setRemoteDescription(message.sdp);
      await applyPendingIce(peer);
      const answer = await peer.connection.createAnswer();
      await peer.connection.setLocalDescription(answer);
      sendSignal({ type: "answer", target: message.fromPeer, sdp: peer.connection.localDescription.toJSON() });
      break;
    }
    case "answer": {
      const connectionId = peerIds.get(message.fromPeer);
      const peer = connectionId && peers.get(connectionId);
      if (peer) {
        await peer.connection.setRemoteDescription(message.sdp);
        await applyPendingIce(peer);
      }
      break;
    }
    case "ice": {
      const connectionId = peerIds.get(message.fromPeer);
      const peer = connectionId && peers.get(connectionId);
      if (!peer) {
        const candidates = orphanIce.get(message.fromPeer) || [];
        if (candidates.length < 64) {
          candidates.push(message.candidate);
          orphanIce.set(message.fromPeer, candidates);
        }
        break;
      }
      if (peer.connection.remoteDescription)
        await peer.connection.addIceCandidate(message.candidate);
      else
        peer.pendingIce.push(message.candidate);
      break;
    }
    }
  };

  const ensureSignaling = () => {
    if (!configuration?.websocketUrl)
      return Promise.reject(new Error("Aya WebRTC signaling is not configured."));
    if (signalingSocket?.readyState === WebSocket.OPEN)
      return Promise.resolve();
    if (signalingPromise)
      return signalingPromise;

    signalingPromise = new Promise((resolve, reject) => {
      const socket = new WebSocket(configuration.websocketUrl);
      signalingSocket = socket;
      let opened = false;
      const failed = () => reject(new Error("Aya WebRTC signaling connection failed."));
      socket.addEventListener("open", () => {
        opened = true;
        resolve();
      }, { once: true });
      socket.addEventListener("error", failed, { once: true });
      socket.addEventListener("close", () => {
        if (signalingSocket === socket)
          signalingSocket = null;
        if (!opened)
          failed();
        for (const peer of [...peers.values()])
          closePeer(peer, true);
      });
      socket.addEventListener("message", event => {
        try {
          const message = JSON.parse(event.data);
          Promise.resolve(handleSignal(message)).catch(error => console.warn("Aya WebRTC signaling message failed", error));
        } catch (error) {
          console.warn("Aya WebRTC ignored an invalid signaling message", error);
        }
      });
    }).finally(() => {
      signalingPromise = null;
    });
    return signalingPromise;
  };

  const configure = async value => {
    stop();
    const signalingUrl = new URL(value.websocketUrl, root.location.href);
    if (root.location.protocol === "https:" && signalingUrl.protocol === "ws:")
      signalingUrl.protocol = "wss:";
    configuration = {
      ...value,
      role: value.role === "host" ? "host" : "guest",
      websocketUrl: signalingUrl.href,
      iceServers: Array.isArray(value.iceServers) ? value.iceServers : []
    };
    engineRole = configuration.role;
    await ensureSignaling();
  };

  const bindEngine = (handle, role) => {
    engineHandle = Number(handle) || 0;
    engineRole = role;
    flushEngineEvents();
    return !!engineHandle && configuration?.role === role;
  };

  const stop = () => {
    for (const peer of [...peers.values()])
      closePeer(peer, false);
    signalingSocket?.close(1000, "shutdown");
    signalingSocket = null;
    signalingPromise = null;
    localPeerId = "";
    engineHandle = 0;
    engineRole = "";
    engineModule = null;
    configuration = null;
    orphanIce.clear();
    pendingEngineEvents.length = 0;
  };

  root.ayaGameWebRtc = {
    configure,
    setModule(module, role) {
      engineModule = module;
      if (role)
        engineRole = role;
      flushEngineEvents();
    },
    startHost(handle) {
      return bindEngine(handle, "host");
    },
    connectClient(handle, transportUrl) {
      if (!/^webrtc:\/\/[0-9]{9}\/?$/.test(String(transportUrl || "")))
        return false;
      return bindEngine(handle, "guest");
    },
    send(handle, connectionId, value) {
      if (Number(handle) !== engineHandle)
        return false;
      const peer = peers.get(Number(connectionId));
      const bytes = normalizedBytes(value);
      return !!peer && !!bytes && queueMessage(peer, bytes);
    },
    close(handle, connectionId) {
      if (Number(handle) !== engineHandle)
        return;
      closePeer(peers.get(Number(connectionId)), false);
    },
    stop,
    debugState() {
      return {
        role: configuration?.role || "",
        localPeerId,
        signalingState: signalingSocket?.readyState ?? WebSocket.CLOSED,
        connections: [...peers.values()].map(peer => ({
          id: peer.connectionId,
          peerId: peer.peerId,
          state: peer.connection.connectionState,
          channel: peer.channel?.readyState || "none",
          bufferedAmount: peer.channel?.bufferedAmount || 0,
          queuedBytes: peer.outboxBytes
        }))
      };
    }
  };
})(typeof window !== "undefined" ? window : globalThis);
