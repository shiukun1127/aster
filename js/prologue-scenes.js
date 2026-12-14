(function (root, factory) {
  const episode = factory();
  if (typeof module === 'object' && module.exports) module.exports = episode;
  if (root) root.ASTERPrologueScenes = episode;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // Approved excerpt from #187 §4.1. This is data for the existing scene adapter,
  // not a renderer and not a new persistence contract.
  const scenes = Object.freeze([
    Object.freeze({
      id: 'prologue-library-lilia-01',
      speakerId: 'lilia',
      text: '「この空白は、最初からあったのかな。それとも、誰かが消したのかな……」'
    }),
    Object.freeze({
      id: 'prologue-library-kael-01',
      speakerId: 'kael',
      text: '「記録にないことを、勝手に決めつけてはいけない」'
    }),
    Object.freeze({
      id: 'prologue-library-mira-01',
      speakerId: 'mira',
      text: '「そうね。空白は、何もなかった証拠とは限らないわ。まだ見つかっていないのかもしれないし、記録する方法が違っていたのかもしれない」'
    })
  ]);

  return Object.freeze({
    id: 'prologue',
    title: '第一章 はじまりの村',
    eyebrow: 'PROLOGUE',
    unlock: 0,
    // Legacy fallback remains available to readers that do not support scenes.
    text: scenes.map(scene => scene.text).join('\n\n'),
    scenes
  });
});
