import { readFileSync, writeFileSync } from 'node:fs';

const file = process.argv[2];
let source = readFileSync(file, 'utf8');

function replaceOnce(before, after) {
  if (source.indexOf(before) < 0 || source.indexOf(before) !== source.lastIndexOf(before)) {
    throw new Error('Unexpected Lampa subtitle implementation: ' + before);
  }
  source = source.replace(before, () => after);
}

replaceOnce('    if (custom_subtitles) custom_subtitles.destroy();\n    stopAss();',
  '    stopAss();\n    if (custom_subtitles) custom_subtitles.destroy();');
replaceOnce('  function stopAss() {', `  function stopAss() {
    if (active_sub) {
      if (custom_subtitles) custom_subtitles.reset();
      Cue.draw('');
    }`);
replaceOnce('video.customSubs = Arrays.clone(list);', `video.customSubs = list.map(function (track) {
      return track.url ? Arrays.clone(track) : track;
    });`);
replaceOnce('if (!sub.ready) {', 'if (sub.url) {');
writeFileSync(file, 'window.lx_subtitles_patched = true;\n' + source); // plugin/opensubtitles.js asks for it
