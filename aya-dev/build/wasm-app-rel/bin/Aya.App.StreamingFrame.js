(() => {
  "use strict";

  const entries = new Map();
  const entriesByGuid = new Map();
  const knownPeers = new Map();
  const pendingStarts = new Set();
  let configuration = null;
  let socket = null;
  let socketPromise = null;
  let reconnectTimer = 0;
  let reconnectDelay = 1500;
  let localPeerId = "";
  let captureStream = null;
  let captureVideo = null;
  let capturePaused = false;
  let audioContext = null;
  let lastAction = { name: "", time: 0 };

  const prompt = document.getElementById("stream-share-prompt");
  const promptStatus = document.getElementById("stream-share-status");
  const promptStart = document.getElementById("stream-share-start");
  const promptCancel = document.getElementById("stream-share-cancel");

  const limitsFor = quality => quality === 1
    ? { width: 640, height: 360, label: "SD 360p at 30 FPS" }
    : { width: 1280, height: 720, label: "HD 720p at 30 FPS" };

  const isController = entry =>
    !!configuration && Number(configuration.userId) === entry.controllingUserId;

  const entriesForGuid = guid => entriesByGuid.get(guid) || [];

  const hasRemoteEntries = () =>
    Array.from(entries.values()).some(entry => entry.streamingType === 0);

  const addGuidEntry = entry => {
    let collection = entriesByGuid.get(entry.guid);
    if (!collection) {
      collection = new Set();
      entriesByGuid.set(entry.guid, collection);
    }
    collection.add(entry);
  };

  const removeGuidEntry = entry => {
    const collection = entriesByGuid.get(entry.guid);
    if (!collection)
      return;
    collection.delete(entry);
    if (!collection.size)
      entriesByGuid.delete(entry.guid);
  };

  const makeVideo = stream => {
    const video = document.createElement("video");
    video.autoplay = true;
    video.muted = true;
    video.playsInline = true;
    video.className = "aya-stream-media-source";
    video.srcObject = stream;
    document.body.appendChild(video);
    video.play().catch(() => {});
    return video;
  };

  const destroyVideo = video => {
    if (!video)
      return;
    video.pause();
    video.srcObject = null;
    video.remove();
  };

  const ensureAudioContext = () => {
    if (audioContext)
      return audioContext;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext)
      return null;
    try {
      audioContext = new AudioContext({ latencyHint: "interactive" });
    } catch {
      audioContext = new AudioContext();
    }
    return audioContext;
  };

  const resumeAudio = () => {
    const context = audioContext;
    if (context?.state === "suspended")
      context.resume().catch(() => {});
  };

  document.addEventListener("pointerdown", resumeAudio, { capture: true, passive: true });
  document.addEventListener("touchstart", resumeAudio, { capture: true, passive: true });
  document.addEventListener("keydown", resumeAudio, { capture: true });

  const disposeAudio = entry => {
    const graph = entry.audio;
    if (!graph)
      return;
    for (const source of graph.scheduledSources || []) {
      try { source.stop(); } catch {}
      try { source.disconnect(); } catch {}
    }
    try { graph.source?.disconnect(); } catch {}
    try { graph.panner.disconnect(); } catch {}
    try { graph.gain.disconnect(); } catch {}
    entry.audio = null;
  };

  const updateAudioPosition = entry => {
    const graph = entry.audio;
    if (!graph)
      return;

    const { x, y, z, valid } = entry.spatial;
    const distance = Math.hypot(x, y, z);
    const nearDistance = 12;
    const cutoffDistance = 180;
    const normalized = valid
      ? Math.max(0, Math.min(1, (cutoffDistance - distance) / (cutoffDistance - nearDistance)))
      : 1;
    const attenuation = entry.remotePaused ? 0 : normalized * normalized;
    const now = graph.context.currentTime;
    graph.gain.gain.cancelScheduledValues(now);
    graph.gain.gain.setTargetAtTime(attenuation, now, 0.025);

    if (graph.panner.positionX) {
      graph.panner.positionX.setTargetAtTime(x, now, 0.02);
      graph.panner.positionY.setTargetAtTime(y, now, 0.02);
      graph.panner.positionZ.setTargetAtTime(z, now, 0.02);
    } else {
      graph.panner.setPosition(x, y, z);
    }
  };

  const attachAudio = (entry, stream) => {
    disposeAudio(entry);
    if (!entry.enableSound || !stream?.getAudioTracks().length)
      return;

    const context = ensureAudioContext();
    if (!context)
      return;
    const audioOnlyStream = new MediaStream(stream.getAudioTracks());
    const source = context.createMediaStreamSource(audioOnlyStream);
    const panner = context.createPanner();
    const gain = context.createGain();
    panner.panningModel = "HRTF";
    panner.distanceModel = "linear";
    panner.refDistance = 1;
    panner.maxDistance = 180;
    panner.rolloffFactor = 1;
    gain.gain.value = 0;
    source.connect(panner);
    panner.connect(gain);
    gain.connect(context.destination);
    entry.audio = { context, source, panner, gain };
    updateAudioPosition(entry);
    resumeAudio();
  };

  const ensureServerAudio = entry => {
    if (entry.audio?.server)
      return entry.audio;
    disposeAudio(entry);
    if (!entry.enableSound)
      return null;
    const context = ensureAudioContext();
    if (!context)
      return null;
    const panner = context.createPanner();
    const gain = context.createGain();
    panner.panningModel = "HRTF";
    panner.distanceModel = "linear";
    panner.refDistance = 1;
    panner.maxDistance = 180;
    panner.rolloffFactor = 1;
    gain.gain.value = 0;
    panner.connect(gain);
    gain.connect(context.destination);
    entry.audio = {
      context,
      source: null,
      panner,
      gain,
      server: true,
      scheduledSources: new Set(),
      nextPlayTime: context.currentTime
    };
    updateAudioPosition(entry);
    resumeAudio();
    return entry.audio;
  };

  const disposeServerImage = entry => {
    if (entry.serverImage && typeof entry.serverImage.close === "function") {
      try { entry.serverImage.close(); } catch {}
    }
    entry.serverImage = null;
  };

  const setEntryVideo = (entry, video, stream, sourcePeerId = "") => {
    if (entry.video && entry.video !== captureVideo && entry.video !== video)
      destroyVideo(entry.video);
    entry.video = video;
    entry.sourcePeerId = sourcePeerId;
    entry.lastVideoTime = -1;
    entry.clearPending = !video;
    if (sourcePeerId)
      attachAudio(entry, stream);
    else
      disposeAudio(entry);
  };

  const signal = payload => {
    if (socket?.readyState !== WebSocket.OPEN)
      return false;
    socket.send(JSON.stringify(payload));
    return true;
  };

  const closePeer = (entry, peerId, clearRemote = true) => {
    const record = entry.peers.get(peerId);
    if (!record)
      return;
    entry.peers.delete(peerId);
    try { record.connection.ontrack = null; } catch {}
    try { record.connection.onicecandidate = null; } catch {}
    try { record.connection.close(); } catch {}
    if (clearRemote && entry.sourcePeerId === peerId) {
      setEntryVideo(entry, null, null);
      entry.remotePaused = false;
    }
  };

  const closeAllPeers = entry => {
    for (const peerId of Array.from(entry.peers.keys()))
      closePeer(entry, peerId);
  };

  const makePeer = (entry, peerId, remoteUserId, offerer) => {
    if (entry.streamingType !== 0)
      return null;
    closePeer(entry, peerId, false);
    // A site can send streams through its TURN server only ("relay"), so
    // players don't learn each other's addresses.
    const connection = new RTCPeerConnection({
      iceServers: configuration?.iceServers || [],
      iceTransportPolicy: configuration?.iceTransportPolicy === "relay" ? "relay" : "all"
    });
    const record = { connection, remoteUserId, pendingCandidates: [] };
    entry.peers.set(peerId, record);

    connection.onicecandidate = event => {
      if (event.candidate) {
        signal({
          type: "ice",
          target: peerId,
          guiId: entry.guid,
          candidate: event.candidate.toJSON ? event.candidate.toJSON() : event.candidate
        });
      }
    };
    connection.onconnectionstatechange = () => {
      if (["failed", "closed"].includes(connection.connectionState))
        closePeer(entry, peerId);
    };
    connection.ontrack = event => {
      if (isController(entry))
        return;
      const stream = event.streams[0] || new MediaStream([event.track]);
      const video = entry.sourcePeerId === peerId && entry.video
        ? entry.video
        : makeVideo(stream);
      if (video.srcObject !== stream)
        video.srcObject = stream;
      setEntryVideo(entry, video, stream, peerId);
    };

    if (offerer && captureStream) {
      for (const track of captureStream.getVideoTracks())
        connection.addTrack(track, captureStream);
      if (entry.enableSound) {
        for (const track of captureStream.getAudioTracks())
          connection.addTrack(track, captureStream);
      }
    }
    return record;
  };

  const applyPendingCandidates = async record => {
    if (!record.connection.remoteDescription)
      return;
    const candidates = record.pendingCandidates.splice(0);
    for (const candidate of candidates) {
      try { await record.connection.addIceCandidate(candidate); } catch (error) {
        console.warn("StreamingFrame rejected an ICE candidate", error);
      }
    }
  };

  const offerToPeer = async (entry, peerId, remoteUserId) => {
    if (entry.streamingType !== 0 || !captureStream || !entry.broadcasting || peerId === localPeerId)
      return;
    try {
      const record = makePeer(entry, peerId, remoteUserId, true);
      const offer = await record.connection.createOffer();
      await record.connection.setLocalDescription(offer);
      signal({ type: "offer", target: peerId, guiId: entry.guid, sdp: record.connection.localDescription });
    } catch (error) {
      console.warn("StreamingFrame could not create an offer", error);
      closePeer(entry, peerId);
    }
  };

  const offerEntryToKnownPeers = entry => {
    if (entry.streamingType !== 0 || !isController(entry) || !entry.broadcasting)
      return;
    for (const [peerId, userId] of knownPeers)
      offerToPeer(entry, peerId, userId);
  };

  const acceptOffer = async (entry, message) => {
    if (entry.streamingType !== 0 || Number(message.fromUser) !== entry.controllingUserId)
      return;
    try {
      const record = makePeer(entry, message.fromPeer, Number(message.fromUser), false);
      await record.connection.setRemoteDescription(message.sdp);
      await applyPendingCandidates(record);
      const answer = await record.connection.createAnswer();
      await record.connection.setLocalDescription(answer);
      signal({
        type: "answer",
        target: message.fromPeer,
        guiId: entry.guid,
        sdp: record.connection.localDescription
      });
    } catch (error) {
      console.warn("StreamingFrame could not accept an offer", error);
      closePeer(entry, message.fromPeer);
    }
  };

  const acceptAnswer = async (entry, message) => {
    if (!isController(entry))
      return;
    const record = entry.peers.get(message.fromPeer);
    if (!record)
      return;
    try {
      await record.connection.setRemoteDescription(message.sdp);
      await applyPendingCandidates(record);
    } catch (error) {
      console.warn("StreamingFrame could not apply an answer", error);
      closePeer(entry, message.fromPeer);
    }
  };

  const acceptCandidate = async (entry, message) => {
    if (!isController(entry) && Number(message.fromUser) !== entry.controllingUserId)
      return;
    const record = entry.peers.get(message.fromPeer);
    if (!record || !message.candidate)
      return;
    if (!record.connection.remoteDescription) {
      record.pendingCandidates.push(message.candidate);
      return;
    }
    try {
      await record.connection.addIceCandidate(message.candidate);
    } catch (error) {
      console.warn("StreamingFrame rejected an ICE candidate", error);
    }
  };

  const handleSignalMessage = async message => {
    if (!message || typeof message.type !== "string")
      return;
    if (message.type === "welcome") {
      reconnectDelay = 1500;
      localPeerId = String(message.peerId || "");
      knownPeers.clear();
      for (const peer of message.peers || [])
        knownPeers.set(String(peer.peerId), Number(peer.userId));
      for (const entry of entries.values())
        offerEntryToKnownPeers(entry);
      return;
    }
    if (message.type === "peer-joined") {
      const peerId = String(message.peerId || "");
      knownPeers.set(peerId, Number(message.userId));
      for (const entry of entries.values()) {
        if (entry.broadcasting)
          offerToPeer(entry, peerId, Number(message.userId));
      }
      return;
    }
    if (message.type === "peer-left") {
      const peerId = String(message.peerId || "");
      knownPeers.delete(peerId);
      for (const entry of entries.values())
        closePeer(entry, peerId);
      return;
    }

    const guiId = String(message.guiId || "");
    for (const entry of entriesForGuid(guiId)) {
      if (message.type === "offer")
        await acceptOffer(entry, message);
      else if (message.type === "answer")
        await acceptAnswer(entry, message);
      else if (message.type === "ice")
        await acceptCandidate(entry, message);
      else if (message.type === "state" && Number(message.fromUser) === entry.controllingUserId) {
        entry.remotePaused = !!message.paused;
        updateAudioPosition(entry);
      } else if (message.type === "stop" && Number(message.fromUser) === entry.controllingUserId) {
        closePeer(entry, message.fromPeer);
        setEntryVideo(entry, null, null);
      }
    }
  };

  const scheduleReconnect = () => {
    if (reconnectTimer || !configuration || !hasRemoteEntries())
      return;
    reconnectTimer = window.setTimeout(() => {
      reconnectTimer = 0;
      ensureSocket().catch(() => {});
    }, reconnectDelay);
    // Retry a relay that keeps turning this player away less and less often
    reconnectDelay = Math.min(reconnectDelay * 2, 30000);
  };

  const ensureSocket = () => {
    if (!configuration?.websocketUrl)
      return Promise.reject(new Error(configuration?.error || "Streaming signaling is unavailable."));
    if (socket?.readyState === WebSocket.OPEN)
      return Promise.resolve(socket);
    if (socketPromise)
      return socketPromise;

    socketPromise = new Promise((resolve, reject) => {
      const candidate = new WebSocket(configuration.websocketUrl);
      socket = candidate;
      candidate.addEventListener("open", () => resolve(candidate), { once: true });
      candidate.addEventListener("error", () => reject(new Error("Streaming signaling connection failed.")), { once: true });
      candidate.addEventListener("message", event => {
        try {
          handleSignalMessage(JSON.parse(event.data));
        } catch (error) {
          console.warn("StreamingFrame ignored an invalid signaling message", error);
        }
      });
      candidate.addEventListener("close", () => {
        if (socket === candidate)
          socket = null;
        socketPromise = null;
        localPeerId = "";
        knownPeers.clear();
        for (const entry of entries.values())
          closeAllPeers(entry);
        scheduleReconnect();
      });
    }).finally(() => {
      if (socket?.readyState !== WebSocket.CONNECTING)
        socketPromise = null;
    });
    return socketPromise;
  };

  const hidePrompt = () => {
    const wasOpen = prompt?.classList.contains("is-open");
    prompt?.classList.remove("is-open");
    prompt?.setAttribute("aria-hidden", "true");
    if (wasOpen) {
      requestAnimationFrame(() => {
        const screen = document.getElementById("screen");
        if (screen && getComputedStyle(screen).display !== "none")
          screen.focus({ preventScroll: true });
      });
    }
  };

  const showPrompt = entry => {
    if (!prompt || !promptStatus)
      return;
    const selected = Array.from(pendingStarts, id => entries.get(id)).filter(Boolean);
    const useHd = selected.some(candidate => candidate.quality === 0);
    const sound = selected.some(candidate => candidate.enableSound);
    promptStatus.textContent = `${limitsFor(useHd ? 0 : 1).label}${sound ? " with shared tab audio" : " without audio"}.`;
    prompt.classList.add("is-open");
    prompt.setAttribute("aria-hidden", "false");
    promptStart?.focus({ preventScroll: true });
  };

  const stopCapture = (notify = true) => {
    const stoppedVideo = captureVideo;
    if (captureStream) {
      for (const track of captureStream.getTracks())
        track.stop();
    }
    captureStream = null;
    capturePaused = false;
    pendingStarts.clear();
    hidePrompt();

    for (const entry of entries.values()) {
      const wasBroadcasting = entry.broadcasting || (!!stoppedVideo && entry.video === stoppedVideo);
      if (!wasBroadcasting)
        continue;
      if (entry.broadcasting && notify) {
        for (const peerId of knownPeers.keys())
          signal({ type: "stop", target: peerId, guiId: entry.guid });
      }
      entry.broadcasting = false;
      closeAllPeers(entry);
      setEntryVideo(entry, null, null);
    }
    destroyVideo(stoppedVideo);
    captureVideo = null;
  };

  const startCapture = () => {
    const selected = Array.from(pendingStarts, id => entries.get(id))
      .filter(entry => entry && entry.streamingType === 0 && isController(entry));
    if (!selected.length) {
      hidePrompt();
      return;
    }
    if (!navigator.mediaDevices?.getDisplayMedia) {
      promptStatus.textContent = "This browser does not support screen sharing.";
      return;
    }

    const useHd = selected.some(entry => entry.quality === 0);
    const includeAudio = selected.some(entry => entry.enableSound);
    const limits = limitsFor(useHd ? 0 : 1);
    promptStart.disabled = true;
    promptStatus.textContent = "Waiting for browser content selection...";

    // Keep getDisplayMedia in this synchronous click handler. Browsers reject
    // it if an await removes the transient user activation first.
    const request = navigator.mediaDevices.getDisplayMedia({
      video: {
        width: { ideal: limits.width, max: limits.width },
        height: { ideal: limits.height, max: limits.height },
        frameRate: { ideal: 30, max: 30 }
      },
      audio: includeAudio
    });
    request.then(async stream => {
      stopCapture(false);
      captureStream = stream;
      captureVideo = makeVideo(stream);
      for (const entry of selected) {
        entry.broadcasting = true;
        setEntryVideo(entry, captureVideo, stream);
      }
      const videoTrack = stream.getVideoTracks()[0];
      if (videoTrack)
        videoTrack.addEventListener("ended", () => stopCapture(true), { once: true });
      hidePrompt();
      await ensureSocket();
      for (const entry of selected)
        offerEntryToKnownPeers(entry);
    }).catch(error => {
      if (error?.name !== "NotAllowedError")
        console.error("StreamingFrame screen capture failed", error);
      promptStatus.textContent = error?.name === "NotAllowedError"
        ? "Content sharing was cancelled."
        : `Content sharing failed: ${error?.message || error}`;
    }).finally(() => {
      promptStart.disabled = false;
      pendingStarts.clear();
    });
  };

  promptStart?.addEventListener("click", event => {
    event.preventDefault();
    event.stopPropagation();
    startCapture();
  });
  promptCancel?.addEventListener("click", event => {
    event.preventDefault();
    event.stopPropagation();
    pendingStarts.clear();
    hidePrompt();
  });
  prompt?.addEventListener("pointerdown", event => event.stopPropagation());

  const action = (runtimeId, name) => {
    const entry = entries.get(Number(runtimeId));
    if (!entry || entry.streamingType !== 0 || !isController(entry))
      return false;

    const now = performance.now();
    if (lastAction.name === name && now - lastAction.time < 100) {
      if (name === "start" && !captureStream) {
        pendingStarts.add(entry.runtimeId);
        showPrompt(entry);
      }
      return true;
    }
    lastAction = { name, time: now };

    if (name === "start") {
      if (!configuration?.websocketUrl) {
        pendingStarts.add(entry.runtimeId);
        showPrompt(entry);
        promptStatus.textContent = configuration?.error || "Streaming signaling is unavailable.";
        promptStart.disabled = true;
        return false;
      }
      if (captureStream) {
        entry.broadcasting = true;
        setEntryVideo(entry, captureVideo, captureStream);
        ensureSocket().then(() => offerEntryToKnownPeers(entry)).catch(console.warn);
        return true;
      }
      pendingStarts.add(entry.runtimeId);
      showPrompt(entry);
      return true;
    }
    if (name === "pause" && captureStream) {
      capturePaused = !capturePaused;
      for (const track of captureStream.getTracks())
        track.enabled = !capturePaused;
      for (const candidate of entries.values()) {
        if (!candidate.broadcasting)
          continue;
        for (const peerId of knownPeers.keys())
          signal({ type: "state", target: peerId, guiId: candidate.guid, paused: capturePaused });
      }
      return true;
    }
    if (name === "stop") {
      stopCapture(true);
      return true;
    }
    return false;
  };

  const registerFrame = (runtimeId, guid, controllingUserId, enableSound, quality, streamingType) => {
    runtimeId = Number(runtimeId);
    let entry = entries.get(runtimeId);
    if (!entry) {
      entry = {
        runtimeId,
        guid: String(guid),
        controllingUserId: Number(controllingUserId),
        enableSound: !!enableSound,
        quality: Number(quality),
        streamingType: Number(streamingType),
        peers: new Map(),
        video: null,
        audio: null,
        sourcePeerId: "",
        broadcasting: false,
        remotePaused: false,
        clearPending: false,
        lastVideoTime: -1,
        serverImage: null,
        serverFrameVersion: 0,
        lastServerFrameVersion: -1,
        serverAssembly: null,
        serverQueuedFrame: null,
        serverDecodePending: false,
        serverGeneration: 0,
        canvas: document.createElement("canvas"),
        context: null,
        spatial: { x: 0, y: 0, z: 0, valid: false }
      };
      entry.context = entry.canvas.getContext("2d", { alpha: false, willReadFrequently: true });
      entries.set(runtimeId, entry);
      addGuidEntry(entry);
    } else {
      if (entry.guid !== String(guid)) {
        removeGuidEntry(entry);
        closeAllPeers(entry);
        entry.guid = String(guid);
        addGuidEntry(entry);
      }
      const wasController = isController(entry);
      const wasBroadcasting = entry.broadcasting;
      const previousType = entry.streamingType;
      entry.controllingUserId = Number(controllingUserId);
      const soundChanged = entry.enableSound !== !!enableSound;
      entry.enableSound = !!enableSound;
      entry.quality = Number(quality);
      entry.streamingType = Number(streamingType);
      if (previousType !== entry.streamingType) {
        entry.broadcasting = false;
        closeAllPeers(entry);
        setEntryVideo(entry, null, null);
        disposeServerImage(entry);
        entry.serverAssembly = null;
        entry.serverQueuedFrame = null;
        entry.serverGeneration += 1;
        entry.clearPending = true;
      }
      if (wasController && !isController(entry) && entry.broadcasting) {
        entry.broadcasting = false;
        closeAllPeers(entry);
        setEntryVideo(entry, null, null);
      }
      if (wasBroadcasting && !entry.broadcasting && captureStream &&
          !Array.from(entries.values()).some(candidate => candidate.broadcasting))
        stopCapture(true);
      if (soundChanged && entry.sourcePeerId && entry.video?.srcObject)
        attachAudio(entry, entry.video.srcObject);
      if (soundChanged && entry.streamingType === 1)
        disposeAudio(entry);
      if (soundChanged && entry.broadcasting)
        offerEntryToKnownPeers(entry);
    }
    if (configuration && entry.streamingType === 0)
      ensureSocket().catch(() => {});
    if (captureStream && isController(entry) && entry.broadcasting)
      offerEntryToKnownPeers(entry);
  };

  const unregisterFrame = runtimeId => {
    const entry = entries.get(Number(runtimeId));
    if (!entry)
      return;
    pendingStarts.delete(entry.runtimeId);
    closeAllPeers(entry);
    disposeAudio(entry);
    if (entry.video && entry.video !== captureVideo)
      destroyVideo(entry.video);
    disposeServerImage(entry);
    entry.serverAssembly = null;
    entry.serverQueuedFrame = null;
    entry.serverGeneration += 1;
    removeGuidEntry(entry);
    entries.delete(entry.runtimeId);
    if (entry.broadcasting && !Array.from(entries.values()).some(candidate => candidate.broadcasting))
      stopCapture(true);
  };

  const updateSpatial = (runtimeId, x, y, z, valid) => {
    const entry = entries.get(Number(runtimeId));
    if (!entry)
      return;
    entry.spatial = {
      x: Number.isFinite(Number(x)) ? Number(x) : 0,
      y: Number.isFinite(Number(y)) ? Number(y) : 0,
      z: Number.isFinite(Number(z)) ? Number(z) : 0,
      valid: !!valid
    };
    updateAudioPosition(entry);
  };

  const decodeServerImage = bytes => {
    const blob = new Blob([bytes], { type: "image/jpeg" });
    if (typeof createImageBitmap === "function") {
      return createImageBitmap(blob);
    }
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.decoding = "async";
      const objectUrl = URL.createObjectURL(blob);
      image.addEventListener("load", () => {
        URL.revokeObjectURL(objectUrl);
        resolve(image);
      }, { once: true });
      image.addEventListener("error", event => {
        URL.revokeObjectURL(objectUrl);
        reject(event);
      }, { once: true });
      image.src = objectUrl;
    });
  };

  const pumpServerFrames = async entry => {
    if (entry.serverDecodePending)
      return;
    entry.serverDecodePending = true;
    try {
      while (entry.serverQueuedFrame) {
        const frame = entry.serverQueuedFrame;
        entry.serverQueuedFrame = null;
        let image;
        try {
          image = await decodeServerImage(frame.data);
        } catch {
          console.warn("StreamingFrame rejected a malformed server frame");
          continue;
        }
        const current = entries.get(entry.runtimeId);
        if (current !== entry || current.streamingType !== 1 || frame.generation !== entry.serverGeneration) {
          try { image.close?.(); } catch {}
          return;
        }
        // Decoding is asynchronous. If a newer compressed frame arrived in
        // the meantime, skip this stale result before it reaches the GPU.
        if (entry.serverQueuedFrame) {
          try { image.close?.(); } catch {}
          continue;
        }
        disposeServerImage(entry);
        entry.serverImage = image;
        entry.serverFrameVersion = frame.sequence;
        entry.clearPending = false;
      }
    } finally {
      entry.serverDecodePending = false;
      if (entry.serverQueuedFrame)
        pumpServerFrames(entry);
    }
  };

  const receiveServerFrame = (runtimeId, sequence, chunkIndex, chunkCount, dataPtr, dataLength, heapU8) => {
    const entry = entries.get(Number(runtimeId));
    sequence = Number(sequence);
    chunkIndex = Number(chunkIndex);
    chunkCount = Number(chunkCount);
    dataPtr = Number(dataPtr);
    dataLength = Number(dataLength);
    if (!entry || entry.streamingType !== 1 || !Number.isInteger(sequence) ||
        !Number.isInteger(chunkIndex) || !Number.isInteger(chunkCount) ||
        chunkCount < 1 || chunkCount > 128 || chunkIndex < 0 || chunkIndex >= chunkCount ||
        !heapU8 || !Number.isInteger(dataPtr) || !Number.isInteger(dataLength) ||
        dataPtr < 0 || dataLength < 1 || dataLength > 32768 || dataPtr + dataLength > heapU8.length)
      return;

    if (!entry.serverAssembly || entry.serverAssembly.sequence !== sequence) {
      entry.serverAssembly = {
        sequence,
        chunks: new Array(chunkCount),
        received: 0
      };
    }
    const assembly = entry.serverAssembly;
    if (assembly.chunks.length !== chunkCount || assembly.chunks[chunkIndex] !== undefined)
      return;
    assembly.chunks[chunkIndex] = heapU8.slice(dataPtr, dataPtr + dataLength);
    assembly.received += 1;
    if (assembly.received !== chunkCount)
      return;

    let byteLength = 0;
    for (const chunk of assembly.chunks)
      byteLength += chunk.byteLength;
    const jpegData = new Uint8Array(byteLength);
    let offset = 0;
    for (const chunk of assembly.chunks) {
      jpegData.set(chunk, offset);
      offset += chunk.byteLength;
    }
    entry.serverAssembly = null;
    entry.serverQueuedFrame = { sequence, data: jpegData, generation: entry.serverGeneration };
    pumpServerFrames(entry);
  };

  const receiveServerAudio = (runtimeId, sequence, channels, samplesPtr, frameCount, heap16) => {
    const entry = entries.get(Number(runtimeId));
    channels = Number(channels);
    frameCount = Number(frameCount);
    if (!entry || entry.streamingType !== 1 || !entry.enableSound || !heap16 ||
        (channels !== 1 && channels !== 2) || !Number.isInteger(frameCount) || frameCount < 1 || frameCount > 5760)
      return;
    const graph = ensureServerAudio(entry);
    if (!graph)
      return;
    resumeAudio();
    if (graph.context.state !== "running")
      return;

    const now = graph.context.currentTime;
    if (graph.nextPlayTime < now || graph.nextPlayTime > now + 0.25)
      graph.nextPlayTime = now + 0.035;
    const buffer = graph.context.createBuffer(channels, frameCount, 48000);
    const sourceOffset = Number(samplesPtr) >>> 1;
    for (let channel = 0; channel < channels; ++channel) {
      const output = buffer.getChannelData(channel);
      for (let frame = 0; frame < frameCount; ++frame)
        output[frame] = heap16[sourceOffset + frame * channels + channel] / 32768;
    }
    const source = graph.context.createBufferSource();
    source.buffer = buffer;
    source.connect(graph.panner);
    graph.scheduledSources.add(source);
    source.addEventListener("ended", () => {
      graph.scheduledSources.delete(source);
      try { source.disconnect(); } catch {}
    }, { once: true });
    source.start(graph.nextPlayTime);
    graph.nextPlayTime += buffer.duration;
  };

  const clearServerFrame = runtimeId => {
    const entry = entries.get(Number(runtimeId));
    if (!entry || entry.streamingType !== 1)
      return;
    disposeServerImage(entry);
    entry.serverAssembly = null;
    entry.serverQueuedFrame = null;
    entry.serverGeneration += 1;
    disposeAudio(entry);
    entry.clearPending = true;
  };

  const takeFrame = (runtimeId, outputPtr, capacity, widthPtr, heightPtr, heapU8, heap32) => {
    const entry = entries.get(Number(runtimeId));
    if (!entry || !heapU8 || !heap32)
      return 0;

    if (entry.clearPending) {
      entry.clearPending = false;
      return -1;
    }

    const serverSource = entry.streamingType === 1;
    const source = serverSource ? entry.serverImage : entry.video;
    if (!source || (!serverSource && source.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) || (!serverSource && entry.remotePaused))
      return 0;
    if (serverSource ? entry.serverFrameVersion === entry.lastServerFrameVersion : source.currentTime === entry.lastVideoTime)
      return 0;

    const sourceWidth = serverSource ? (source.width || source.naturalWidth) : source.videoWidth;
    const sourceHeight = serverSource ? (source.height || source.naturalHeight) : source.videoHeight;
    if (!sourceWidth || !sourceHeight)
      return 0;
    const limits = limitsFor(entry.quality);
    const scale = Math.min(1, limits.width / sourceWidth, limits.height / sourceHeight);
    const width = Math.max(2, Math.floor(sourceWidth * scale));
    const height = Math.max(2, Math.floor(sourceHeight * scale));
    const byteCount = width * height * 4;
    if (byteCount > capacity)
      return 0;

    if (entry.canvas.width !== width)
      entry.canvas.width = width;
    if (entry.canvas.height !== height)
      entry.canvas.height = height;
    try {
      entry.context.drawImage(source, 0, 0, width, height);
      const pixels = entry.context.getImageData(0, 0, width, height).data;
      heapU8.set(pixels, outputPtr);
    } catch (error) {
      console.warn("StreamingFrame could not copy a video frame", error);
      return 0;
    }
    heap32[widthPtr >>> 2] = width;
    heap32[heightPtr >>> 2] = height;
    if (serverSource)
      entry.lastServerFrameVersion = entry.serverFrameVersion;
    else
      entry.lastVideoTime = source.currentTime;
    return byteCount;
  };

  const state = runtimeId => {
    const entry = entries.get(Number(runtimeId));
    if (!entry)
      return 0;
    if (entry.streamingType === 1)
      return entry.serverImage ? 2 : 0;
    if (pendingStarts.has(entry.runtimeId))
      return 1;
    if (isController(entry) && entry.broadcasting && captureStream)
      return capturePaused ? 3 : 2;
    if (entry.video)
      return entry.remotePaused ? 3 : 2;
    if (isController(entry) && configuration && !configuration.websocketUrl)
      return 4;
    return 0;
  };

  const configure = value => {
    configuration = value || { error: "Streaming signaling is unavailable." };
    if (configuration.websocketUrl) {
      try {
        const signalingUrl = new URL(configuration.websocketUrl, window.location.href);
        if (window.location.protocol === "https:" && signalingUrl.protocol === "ws:")
          signalingUrl.protocol = "wss:";
        configuration.websocketUrl = signalingUrl.href;
      } catch (error) {
        configuration = {
          ...configuration,
          websocketUrl: "",
          error: `Invalid streaming signaling URL: ${error?.message || error}`
        };
      }
    }
    if (Array.from(entries.values()).some(entry => entry.streamingType === 0))
      ensureSocket().catch(() => {});
  };

  const shutdown = (notify = true) => {
    stopCapture(notify);
    configuration = null;
    clearTimeout(reconnectTimer);
    reconnectTimer = 0;
    for (const entry of entries.values()) {
      closeAllPeers(entry);
      disposeAudio(entry);
      if (entry.video && entry.video !== captureVideo)
        destroyVideo(entry.video);
      entry.video = null;
      disposeServerImage(entry);
      entry.serverAssembly = null;
      entry.serverQueuedFrame = null;
      entry.serverGeneration += 1;
      entry.sourcePeerId = "";
    }
    try { socket?.close(); } catch {}
    socket = null;
    socketPromise = null;
    localPeerId = "";
    knownPeers.clear();
  };

  window.ayaStreamingFrame = {
    configure,
    registerFrame,
    unregisterFrame,
    updateSpatial,
    takeFrame,
    receiveServerFrame,
    receiveServerAudio,
    clearServerFrame,
    action,
    state,
    stop: () => shutdown(true),
    debugState: () => ({
      configured: !!configuration?.websocketUrl,
      localPeerId,
      peers: Array.from(knownPeers.entries()),
      entries: Array.from(entries.values(), entry => ({
        runtimeId: entry.runtimeId,
        guid: entry.guid,
        controllingUserId: entry.controllingUserId,
        broadcasting: entry.broadcasting,
        connectedPeers: Array.from(entry.peers.keys())
      })),
      capturing: !!captureStream,
      paused: capturePaused
    })
  };

  window.addEventListener("pagehide", () => {
    shutdown(false);
    if (audioContext)
      audioContext.close().catch(() => {});
  }, { once: true });
})();
