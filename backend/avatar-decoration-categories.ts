export const AVATAR_DECORATION_CATEGORIES = [
  'Seasonal & Holidays',
  'Gaming',
  'Anime & TV',
  'Characters & Mascots',
  'Fantasy & Magic',
  'Sci-Fi & Tech',
  'Animals & Creatures',
  'Nature & Floral',
  'Food & Drink',
  'Aesthetic & Vibe',
] as const;

export type AvatarDecorationCategory = (typeof AVATAR_DECORATION_CATEGORIES)[number];

/** Assigns each source collection item to the same broad browse categories used by the reference gallery. */
export function categorizeAvatarDecoration(collection: string, name: string, description: string): AvatarDecorationCategory {
  const group = collection.toLowerCase();
  const item = name.toLowerCase();
  const details = description.toLowerCase();
  const all = `${group} ${item} ${details}`;

  if (/halloween|snowsgiving|winter wonderland|valentines?|lunar (?:eclipse|new year)|autumn equinox|\\bfall(?: 2)?\\b|spring '23|springtoon|summer bliss|spooky night|holiday|christmas|easter/.test(all)) {
    return 'Seasonal & Holidays';
  }

  if (/mushcaps|mooncaps|stinkums|goblin stinkums/.test(item)) return 'Characters & Mascots';

  if (/breakfast|chibi cafe|shenanigans/.test(group) || /bubble tea|coffee|fried egg|toast|donut|pancake|blueberry jam|food|drink/.test(item)) {
    return 'Food & Drink';
  }

  if (/borderlands|civilization vii|ggez|zen protocol|street fighter|valorant|palworld|arcade|dojos?/.test(group) ||
      /exclusive to .{0,100}quest|\\bfortnite\\b|\\bwarframe\\b|\\bsonic racing\\b|\\bbloons\\b|\\b2xko\\b|\\bskate\\./.test(details)) {
    return 'Gaming';
  }

  if (/dragon ball|fantastic 4|my hero academia|spirit blossom beyond|skibidi toilet|star wars|arcane|spongebob|anime/.test(group) ||
      /\\bminions\\b|\\bspongebob\\b|\\bdragon ball\\b|\\bmarvel\\b/.test(all)) {
    return 'Anime & TV';
  }

  if (/cyberpunk|steampunk|disxcore|discord 8th birthday|\\bgalaxy\\b|feelin' retro/.test(group) ||
      /cybernetic|futuristic|gyroscope|hologram|spaceport|digital sunrise|mecha|robot|sci[- ]?fi|tech/.test(all)) {
    return 'Sci-Fi & Tech';
  }

  if (/fantasy|mythical creatures|dungeons & dragons|dark fantasy|elements|pirates/.test(group) ||
      /wizard|fairy|phoenix|dragon|magic|enchanted|angel|devil|witch|sorcer/.test(all)) {
    return 'Fantasy & Magic';
  }

  if (/monsters|cozy valley|kawaii mode|the vault/.test(group) ||
      /cat|kitten|dog|puppy|bear|bunny|rabbit|frog|fox|wolf|bird|owl|deer|panda|tactibear|spider|butterfl|bee|animal|creature/.test(item)) {
    return 'Animals & Creatures';
  }

  if (/secret garden|springtoon|summer bliss|lofi vibes/.test(group) ||
      /flower|floral|rose|sakura|blossom|leaf|leaves|forest|tree|sunflower|petal|garden|nature|chrysanthemum/.test(all)) {
    return 'Nature & Floral';
  }

  if (/aespa|jennie|lofi girl|spongebob|arcane|anime|dragon ball|my hero academia/.test(group)) {
    return 'Anime & TV';
  }

  return 'Aesthetic & Vibe';
}
