const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, statSync } = require('node:fs');
const { resolve } = require('node:path');
const { article } = require('../tools/lib/aura-history-parser.cjs');
const { updateProfile } = require('../tools/fetch/refresh-aura-directory.cjs');
const { isAudioUpload } = require('../tools/lib/aura-soundtracks.cjs');

const read = path => readFileSync(resolve(__dirname, '..', path), 'utf8');

test('the directory index covers the sorted catalogue and links to each profile without JavaScript', () => {
    const html = read('auras/index.html');
    const index = JSON.parse(html.match(/id="aura-directory-data">([\s\S]*?)<\/script>/)[1]);
    const catalogue = JSON.parse(read('data/auras/catalogue.json'));
    assert.deepEqual(index.map(row => row.slug), catalogue.map(entry => entry.slug));
    assert.equal(new Set(index.map(row => row.slug)).size, index.length);
    const links = [...html.matchAll(/<li><a href="\.\/([^"]+)\/">/g)].map(match => match[1]);
    assert.deepEqual(links, index.map(row => row.slug));
    for (const { slug, revisionId } of catalogue) {
        const profile = read(`auras/${slug}/index.html`);
        if (revisionId) assert.ok(profile.includes(`?oldid=${revisionId}"`), slug);
    }
});

test('each Ado biome and aura page uses its own concert recording', () => {
    const directory = read('auras/index.html');
    const catalogue = JSON.parse(read('data/auras/catalogue.json'));
    const { concertSongs } = JSON.parse(read('data/events/ado2026.json'));
    for (const { id, title, biome } of concertSongs) {
        const entry = catalogue.find(aura => aura.concert?.song === title);
        assert.equal(entry.concert.biome.name, biome.name);
        const media = `files/videos/events/ado/directory/${id}.mp4`;
        assert.ok(statSync(resolve(__dirname, '..', media)).size > 0, id);
        const option = directory.split(`<option value="${title} concert"`)[1]?.split('</option>')[0];
        assert.ok(option?.includes(`data-music="../${media}"`), title);
        assert.ok(option.includes(`data-background="../${entry.background}"`), title);
        const profile = read(`auras/${entry.slug}/index.html`);
        const tracks = [...profile.matchAll(/data-aura-music="([^"]*)"/g)];
        assert.ok(tracks.length >= 2, title);
        for (const [, track] of tracks) assert.equal(track, '../../' + media, title);
    }
});

test('custom menus keep native selects hidden and out of label activation', () => {
    for (const file of ['index.html', 'rotatosimulator/index.html', 'auras/index.html']) {
        const html = read(file);
        const selects = [...html.matchAll(/<select\b[^>]*\bform-field__input--native\b[^>]*>/g)];
        assert.ok(selects.length, file);
        for (const [select] of selects) {
            const id = select.match(/\bid="([^"]+)"/)[1];
            assert.match(select, /\shidden[\s>]/, id);
            assert.ok(!html.includes(`for="${id}"`), id);
        }
    }
});

test('a refresh keeps past descriptions once, even without a matching gallery', () => {
    const content = `{{Quote|1=<tabber>
|-|Description=New description
|-|Description (Old)=Original description
</tabber>|2=Description}}
{{Aura Infobox|aura_rarity=Unobtainable|rarity_name=Event}}
==Profile==
It was bought from [[Jack The Pumpkin]] for 20,000 Hallow Points.`;
    const aura = article({title: 'Example', revisions: [{revid: 5, slots: {main: {content}}}]});
    const refresh = previous => updateProfile(aura, previous, {}, {}, {});
    const profile = refresh(null);
    assert.equal(profile.versions[0].facts.obtainment, 'Bought from Jack The Pumpkin for 20,000 Hallow Points.');
    assert.deepEqual(profile.versions.map(v => v.description), ['New description', 'Original description']);
    assert.deepEqual(refresh(profile), profile);
});

test('MediaWiki Ogg files with a video stream are excluded from soundtracks', () => {
    assert.equal(isAudioUpload({mime: 'application/ogg', width: 0, height: 0}), true);
    assert.equal(isAudioUpload({mime: 'application/ogg', width: 640, height: 360}), false);
    assert.equal(isAudioUpload({mime: 'audio/mpeg'}), true);
});
