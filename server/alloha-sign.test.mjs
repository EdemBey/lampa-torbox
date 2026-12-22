import assert from 'node:assert/strict';
import test from 'node:test';
import { borthFor, episodeKey, numberSame, mapPlaylist, YB, pickQuality, reportOf, skipsOf, sourceFor, withDeadline } from './alloha-sign.mjs';

test('withDeadline: the value in time, a deadline error when late, a late failure stays handled', async () => {
  assert.equal(await withDeadline(Promise.resolve(5), 50), 5);
  await assert.rejects(withDeadline(Promise.reject(new Error('boom')), 50), /boom/);
  let late;
  const slow = new Promise((_, bad) => { late = bad; });
  await assert.rejects(withDeadline(slow, 20), (e) => e.deadline === true);
  // the work fails after the deadline: no unhandled rejection reaches the process
  late(new Error('too late'));
  await new Promise((r) => setTimeout(r, 10));
});

test('Borth matches the player byte for byte', () => {
  // Captured from a live player page together with the Borth it sent.
  const viewport = 'GrQENotW5DxG1cVJ52p1B1LlmVkUT2W2GGXc1tMw1tUhZtl68w3HRyWqaaZdWGWk2TTTX30HceQVVWVcNMOaMMNW';
  const signed = 'cGlWWW16NkQ1M2t8MTc5NTMwMTE5OXw3a3pDc01HeHNLQmtRVVVxVkUyWUo2VThWc21GaWZqa2tBZGtGdGJ1WXlr';
  assert.equal(borthFor(viewport), YB + '|' + signed);
});

test('the signature is a permutation of the viewport, at any length', () => {
  for (const viewport of ['a', 'abc', 'GrQENotW5DxG1cVJ52p1B1LlmVkUT2W2GGXc1tMw1tUhZtl68w3HRyWqaaZdWGWk2TTTX30HceQVVWVcNMOaMMNW', 'x'.repeat(64)]) {
    const signed = borthFor(viewport).slice(YB.length + 1);
    assert.equal(signed.length, viewport.length);
    assert.deepEqual([...signed].sort(), [...viewport].sort());
  }
});

test('pickQuality never asks for a resolution the stream lacks', () => {
  const have = { 360: 'a', 720: 'b' };
  assert.equal(pickQuality(have, '1080'), '720');
  assert.equal(pickQuality(have, '500'), '360');
  assert.equal(pickQuality(have, '360'), '360');
  assert.equal(pickQuality(have, '240'), '360');
  assert.equal(pickQuality(have, undefined), '360');
  // A stream that only starts at 720 still plays when the default asks for less.
  assert.equal(pickQuality({ 720: 'b' }, '360'), '720');
  assert.throws(() => pickQuality({}, '1080'), /no qualities/);
});

test('episodeKey separates films but ignores cache-busting params', () => {
  const a = 'https://lutheran-as.stravers.live/?token_movie=aaa&token=t&translation=197&season=1&episode=4';
  const b = 'https://lutheran-as.stravers.live/?token_movie=aaa&token=t&translation=197&season=1&episode=5';
  const c = 'https://lutheran-as.stravers.live/?token_movie=bbb&token=t&translation=197&season=1&episode=4';
  const junk = a + '&x=1';
  assert.notEqual(episodeKey(a), episodeKey(b));
  assert.notEqual(episodeKey(a), episodeKey(c));
  assert.equal(episodeKey(a), episodeKey(junk));
  assert.notEqual(episodeKey('https://x.live/embed?id=1'), episodeKey('https://x.live/embed?id=2'));
});
test('mapPlaylist stamps each segment with its start time and nothing else', () => {
  const seen = [];
  const pl = [
    '#EXTM3U',
    '#EXT-X-MAP:URI="init.mp4"',
    '#EXTINF:6.0,', 'seg-1.m4s',
    '#EXTINF:4.0,', 'seg-2.m4s',
    '#EXT-X-DISCONTINUITY',
    '#EXTINF:6.0,', 'seg-3.m4s',
    'stray.m4s',
    '#EXT-X-ENDLIST',
  ].join('\n');
  mapPlaylist(pl, 'https://cdn.example/0/x/index.m3u8', (url, t) => { seen.push([url.split('/').pop(), t]); return url; });
  assert.deepEqual(seen, [['init.mp4', undefined], ['seg-1.m4s', 0], ['seg-2.m4s', 6], ['seg-3.m4s', 10], ['stray.m4s', undefined]]);
});

test('mapPlaylist gives the variants of a master playlist no position', () => {
  const seen = [];
  mapPlaylist('#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1\nindex-1.m3u8', 'https://cdn.example/0/x/master.m3u8', (url, t) => { seen.push(t); return url; });
  assert.deepEqual(seen, [undefined]);
});

test('sourceFor picks the audio track by label and falls back to the default', () => {
  const info = { sources: [
    { label: '(Russian) MVO (HDRezka) 18+', audioId: '1', default: false, qualities: { 360: 'a' } },
    { label: '(Russian) Dub (Red Head Sound) 18+', audioId: '2', default: true, qualities: { 360: 'b' } },
    { label: '(English) 9', audioId: '9', default: false, qualities: { 360: 'c' } },
  ] };
  const q = (label) => 'https://x.live/embed?audio=' + encodeURIComponent(label);
  assert.equal(sourceFor(info, q('(Russian) MVO (HDRezka) 18+')), info.sources[0]);
  assert.equal(sourceFor(info, q('(English) 9')), info.sources[2]);
  // Learned from an episode with one track more.
  assert.equal(sourceFor(info, q('(English) 10')), info.sources[2]);
  // "18+" is part of the name, not a number to drop.
  assert.equal(sourceFor(info, q('(Russian) MVO (HDRezka)')), info.sources[1]);
  assert.equal(sourceFor(info, 'https://x.live/embed'), info.sources[1]);
  assert.equal(sourceFor(info, 'https://x.live/embed?audio='), info.sources[1]);
  assert.equal(sourceFor(info, q('(French) 3')), info.sources[1]);
  assert.equal(sourceFor(info, 'not a url?audio=x'), info.sources[1]);
  const both = { sources: [
    { label: '(Russian) MVO (HDRezka)', default: true, qualities: { 360: 'a' } },
    { label: '(Russian) MVO (HDRezka) 18+', default: false, qualities: { 360: 'b' } },
  ] };
  assert.equal(sourceFor(both, q('(Russian) MVO (HDRezka) 18+')), both.sources[1]);
  assert.equal(sourceFor(both, q('(Russian) MVO (HDRezka)')), both.sources[0]);
});

test('numberSame keeps two tracks of one name apart', () => {
  const src = [{ label: 'TVShows', default: true }, { label: 'TVShows' }, { label: null }, { label: 'TVShows' }];
  const out = numberSame(src);
  assert.deepEqual(out.map((x) => x.label), ['TVShows', 'TVShows 2', null, 'TVShows 3']);
  const q = (label) => 'https://x.live/embed?audio=' + encodeURIComponent(label);
  assert.equal(sourceFor({ sources: out }, q('TVShows 2')), out[1]);
  assert.equal(sourceFor({ sources: out }, q('TVShows')), out[0]);
});

test('skipsOf converts bnsi.skipTime to TheIntroDB v4 shape', () => {
  assert.deepStrictEqual(skipsOf('0-0,1345-1441'), { intro: [], credits: [{ start_ms: 1345000, end_ms: 1441000 }] });
  assert.deepStrictEqual(skipsOf('64-153,1338-1377'), { intro: [{ start_ms: 64000, end_ms: 153000 }], credits: [{ start_ms: 1338000, end_ms: 1377000 }] });
  assert.deepStrictEqual(skipsOf(undefined), { intro: [], credits: [] });
  assert.deepStrictEqual(skipsOf(false), { intro: [], credits: [] });
  assert.deepStrictEqual(skipsOf('junk'), { intro: [], credits: [] });
});

// The player's AA(quality, audioId): track_id is the playing track's audioId. With '1' for every track a film's CDN
// refused all but the first ~16 s of any other voice (stream_token_invalid, The Odyssey, 2026-12-08).
test('reportOf names the playing track by its audioId', () => {
  const m = JSON.parse(reportOf('playback_start', 125.9, '1080', '7', 1700000000000));
  assert.deepEqual(m, { type: 'playback_start', current_time: 125, resolution: '1080', track_id: '7', speed: 1, subtitle: -1, ts: 1700000000000 });
  assert.equal(JSON.parse(reportOf('playing', undefined, '720', null, 1)).track_id, '1');
  assert.equal(JSON.parse(reportOf('playing', undefined, '720', null, 1)).current_time, 0);
});
