const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const history = require('../../data/auras/history.json');

// Studio roles from https://wikiwiki.jp/solsrng/9%2Cクレジット and
// https://solsrngwiki.com/wiki/sols-studio/. Include past handles where known.
const team = [
    ['Sol’s Studio', ['Sol · YGvw_Sol', '54_xyz · Owner', '53_Axis · Co-owner']],
    ['Programming & game design', ['2word7 · Word', 'xcvbwer123', 'L_02L', 'nofair2002', 'ProgramArtist']],
    ['Modeling & UGC', ['Gold_Octopus', 'Rex_ye']],
    ['Developers through the years', ['hschu_hschu', 'dalUL', 'Nova', 'working_cat', 'chumering']]
];

// Supplement the aura history with community credits from
// https://solsrngwiki.com/wiki/accepted-auras/ (the Added section).
const community = [
    'chinaboi1', 'iamdarkk', 'aptaltruist', 'chickenhorsey', 'streetfighter20001', '1tent',
    'chrieemas', 'somewhatdino', 'AMilkySky', 'Leafrin', 'Frei', 'End0_114', 'merisian_',
    'cat2194', 'mr.yellowegg', '.sawni', 'mrrhinofaded', 'Nqtices', 'meltedwaffles',
    'enderworks', 'itsmedanny2k9', 'wrtlamm', 'Blueguys', 'third___person', 'blueguy1011',
    'axzelus_thai10ok', 'sylentdeath', 'glitchyandhat', 'sillyplungus', 'pinorpled',
    'taka_shun.', 'escker.', 'leollopes', 'sixty.two', 'godefie', 'kvbii', 'acronomy',
    'maxmdp_', 'vinallac', 'royalfru', 'Jaydi', 'Jonah'
];
const names = new Map();
function add(name) {
    if (!names.has(name.toLowerCase())) names.set(name.toLowerCase(), name);
}
for (const profile of Object.values(history.profiles)) {
    for (const version of profile.versions) {
        const credit = version.facts?.creator || '';
        for (const match of credit.matchAll(/@([a-zA-Z0-9_]+)/g)) add(match[1]);
    }
}
community.forEach(add);
for (const [, members] of team) {
    for (const member of members) names.delete(member.split(' · ')[0].toLowerCase());
}
const artists = [...names.values()].sort((a, b) => a.localeCompare(b, 'en'));
const output = path.join(root, 'scripts/events/anniversary-credits.js');
const source = 'globalThis.AnniversaryCredits = ' + JSON.stringify({ team, artists }, null, 4) + ';\n';
if (!fs.existsSync(output) || fs.readFileSync(output, 'utf8') !== source) fs.writeFileSync(output, source);
console.log(`Built anniversary credits for ${artists.length} aura and concept artist names plus the studio team.`);
