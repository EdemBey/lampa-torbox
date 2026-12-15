import assert from 'node:assert';
import { read, slice } from './_slice.mjs';

const { standard, foreignBar } = new Function(slice(read('mobile_ui.js'), 'mobile-core') + '\nreturn { standard, foreignBar };')();

// a grid only for rows of Lampa's own cards
assert(standard(['card selector layer--visible', 'card selector', 'card-more selector']));
assert(standard(['card-episode selector layer--visible', 'card-episode selector']));
assert(!standard([]));
assert(!standard(['card selector', 'my-plugin-tile selector']));
assert(!standard(['cardx', 'card']));
// wide cards of other plugins keep their own row
assert(!standard(['card card--wide selector', 'card card--wide selector']));
// a bottom bar another plugin rebuilt is left alone
assert(!foreignBar(['back', 'main', 'search', 'settings'], false));
assert(!foreignBar(['back', 'main', 'lxm_shots', 'search', 'lxm_book', 'settings'], false));
assert(foreignBar(['main', 'movie', 'tv', 'search'], false)); // navigation_bar.js copies the menu's items
assert(foreignBar(['back', 'main', 'search', 'settings'], true)); // tricks NavyBar hides it
console.log('mobile-ui OK');
