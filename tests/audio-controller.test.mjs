import test from "node:test";
import assert from "node:assert/strict";
import { createAudioController, isSafeAudioTrack, normalizeAudioSettings } from "../src/audio/audio-controller.mjs";

const clearedTrack = {
  audioId: "home-theme",
  category: "bgm",
  assetPath: "assets/audio/home/theme.mp3",
  contexts: ["home"],
  defaultGain: 0.35,
  rights: { status: "cleared" },
  review: { status: "approved" },
};

function setup(manifest = { schemaVersion: 1, tracks: [clearedTrack] }) {
  const values = new Map();
  const storage = { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  const made = [];
  const controller = createAudioController({
    storage, manifest,
    audioFactory: (src) => {
      const player = {
        src, volume: 1, paused: true, currentTime: 0, playCount: 0,
        play: async function () { this.paused = false; this.playCount++; },
        pause: function () { this.paused = true; },
      };
      made.push(player); return player;
    },
  });
  return { controller, made, storage };
}

test("settings are clamped and malformed values safely fall back", () => {
  assert.deepEqual(normalizeAudioSettings({ muted: true, volumes: { bgm: 2, voice: -1 } }), {
    muted: true, volumes: { bgm: 1, ambience: 1, "ui-se": 1, voice: 0, motif: 1 },
  });
});

test("audio cannot play before an explicit unlock gesture", async () => {
  const { controller, made } = setup();
  assert.equal(await controller.playContext("home"), false);
  assert.equal(made.length, 0);
  controller.unlock();
  assert.equal(await controller.playContext("home"), true);
  assert.equal(made.length, 1);
});

test("only rights-cleared, reviewed local assets are eligible", async () => {
  assert.equal(isSafeAudioTrack(clearedTrack), true);
  assert.equal(isSafeAudioTrack({ ...clearedTrack, assetPath: "assets/audio/../private.mp3" }), false);
  assert.equal(isSafeAudioTrack({ ...clearedTrack, rights: { status: "unknown" } }), false);
  const { controller, made } = setup({ tracks: [{ ...clearedTrack, rights: { status: "unknown" } }] });
  controller.unlock();
  assert.equal(await controller.playContext("home"), false);
  assert.equal(made.length, 0);
});

test("muting immediately silences active playback and persists separately", async () => {
  const { controller, made, storage } = setup();
  controller.unlock();
  await controller.playContext("home");
  controller.setMuted(true);
  assert.equal(made[0].volume, 0);
  assert.equal(JSON.parse(storage.getItem("aster-audio-settings-v1")).muted, true);
});

test("volume updates affect only the selected category and are clamped", async () => {
  const { controller, made } = setup();
  controller.unlock();
  await controller.playContext("home");
  assert.equal(controller.setVolume("bgm", 0.2), true);
  assert.equal(made[0].volume, 0.07);
  assert.equal(controller.setVolume("unknown", 0.5), false);
});

test("missing tracks, unknown contexts and failed playback are graceful", async () => {
  const { controller } = setup({ tracks: [] });
  controller.unlock();
  assert.equal(await controller.playContext("home"), false);
  assert.equal(await controller.playContext("not-a-context"), false);
  const failing = createAudioController({
    manifest: { tracks: [clearedTrack] },
    audioFactory: () => ({ play: async () => { throw new Error("blocked"); }, pause() {} }),
    storage: { getItem: () => null, setItem() {} },
  });
  failing.unlock();
  assert.equal(await failing.playContext("home"), false);
  assert.deepEqual(failing.snapshot().activeCategories, []);
});

test("stop and destroy release active players", async () => {
  const { controller, made } = setup();
  controller.unlock();
  await controller.playContext("home");
  controller.stop("bgm");
  assert.equal(made[0].paused, true);
  assert.equal(controller.snapshot().activeCategories.length, 0);
  await controller.playContext("home");
  controller.destroy();
  assert.equal(made[1].paused, true);
  assert.equal(controller.snapshot().unlocked, false);
});
