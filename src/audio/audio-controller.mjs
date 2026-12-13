const STORAGE_KEY = "aster-audio-settings-v1";
const CATEGORIES = new Set(["bgm", "ambience", "ui-se", "voice", "motif"]);
const CONTEXTS = new Set(["home", "study", "atlas", "region", "story", "bond", "reward", "event", "ui"]);

export function normalizeAudioSettings(value = {}) {
  const volumes = value && typeof value.volumes === "object" && value.volumes ? value.volumes : {};
  const normalized = {};
  for (const category of CATEGORIES) {
    const amount = Number(volumes[category]);
    normalized[category] = Number.isFinite(amount) ? Math.min(1, Math.max(0, amount)) : 1;
  }
  return { muted: value?.muted === true, volumes: normalized };
}

export function isSafeAudioTrack(track) {
  if (!track || typeof track !== "object") return false;
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(track.audioId || "")) return false;
  if (!CATEGORIES.has(track.category) || !Array.isArray(track.contexts)) return false;
  if (!track.contexts.length || track.contexts.some((item) => !CONTEXTS.has(item))) return false;
  if (!/^assets\/audio\/(?:[a-z0-9_-]+\/)*[a-z0-9][a-z0-9_-]*\.(mp3|ogg|wav|m4a|webm)$/.test(track.assetPath || "")) return false;
  return track.rights?.status === "cleared" && track.review?.status === "approved";
}

function getDefaultStorage() {
  try { return globalThis.localStorage; } catch { return null; }
}

export function createAudioController({
  audioFactory = (src) => new Audio(src),
  storage = getDefaultStorage(),
  manifest = { schemaVersion: 1, tracks: [] },
  onStateChange = () => {},
} = {}) {
  const settings = normalizeAudioSettings(readSettings(storage));
  const players = new Map();
  let unlocked = false;
  let destroyed = false;

  function readSettings(store) {
    try { return JSON.parse(store?.getItem(STORAGE_KEY) || "{}"); } catch { return {}; }
  }
  function persist() {
    try { storage?.setItem(STORAGE_KEY, JSON.stringify(settings)); } catch { /* Audio preferences are non-critical. */ }
  }
  function emit() {
    onStateChange({ unlocked, muted: settings.muted, volumes: { ...settings.volumes } });
  }
  function stop(category) {
    const player = players.get(category);
    if (!player) return;
    try { player.pause(); player.currentTime = 0; } catch { /* Ignore detached media elements. */ }
    players.delete(category);
  }
  function setVolume(category, value) {
    if (!CATEGORIES.has(category)) return false;
    const amount = Number(value);
    if (!Number.isFinite(amount)) return false;
    settings.volumes[category] = Math.min(1, Math.max(0, amount));
    const player = players.get(category);
    if (player) player.volume = settings.volumes[category] * (settings.muted ? 0 : 1);
    persist(); emit();
    return true;
  }
  function setMuted(muted) {
    settings.muted = muted === true;
    for (const [category, player] of players) {
      player.volume = settings.volumes[category] * (settings.muted ? 0 : 1);
    }
    persist(); emit();
    return settings.muted;
  }
  function unlock() {
    if (destroyed) return false;
    unlocked = true;
    emit();
    return true;
  }
  async function playContext(context, category = "bgm") {
    if (destroyed || !unlocked || settings.muted || !CONTEXTS.has(context) || !CATEGORIES.has(category)) return false;
    const track = (manifest?.tracks || []).find((item) =>
      item.category === category && item.contexts?.includes(context) && isSafeAudioTrack(item)
    );
    if (!track) return false;
    stop(category);
    let player;
    try {
      player = audioFactory("./" + track.assetPath.replace(/^\.\//, ""));
      player.preload = "none";
      player.loop = ["bgm", "ambience"].includes(category);
      player.volume = settings.volumes[category] * Math.min(0.5, Math.max(0, Number(track.defaultGain) || 0));
      if (track.loop && Number.isFinite(track.loop.startMs) && Number.isFinite(track.loop.endMs)) {
        player.addEventListener?.("loadedmetadata", () => {
          if (player.duration * 1000 >= track.loop.endMs) player.currentTime = track.loop.startMs / 1000;
        }, { once: true });
      }
      players.set(category, player);
      await player.play();
      return true;
    } catch {
      if (players.get(category) === player) players.delete(category);
      try { player?.pause(); } catch { /* No-op. */ }
      return false;
    }
  }
  function stopAll() {
    for (const category of [...players.keys()]) stop(category);
  }
  function destroy() {
    stopAll(); destroyed = true; unlocked = false; emit();
  }
  function snapshot() {
    return { unlocked, muted: settings.muted, volumes: { ...settings.volumes }, activeCategories: [...players.keys()] };
  }

  emit();
  return { unlock, playContext, stop, stopAll, setMuted, setVolume, destroy, snapshot };
}
