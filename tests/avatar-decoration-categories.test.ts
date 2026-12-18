import assert from 'node:assert/strict';
import test from 'node:test';
import { categorizeAvatarDecoration } from '../backend/avatar-decoration-categories';

test('maps source collections and decorations into the reference gallery categories', () => {
  assert.equal(categorizeAvatarDecoration("Halloween '25", 'Trick Pumpkin', 'A spooky pumpkin.'), 'Seasonal & Holidays');
  assert.equal(categorizeAvatarDecoration('Quests', 'Daredevil', 'Exclusive to Marvel Rivals Quest for a limited time.'), 'Gaming');
  assert.equal(categorizeAvatarDecoration('Anime 3', 'Heartbloom', 'Let your love blossom.'), 'Anime & TV');
  assert.equal(categorizeAvatarDecoration('The Vault', 'Goblin Stinkums', 'A goblin mascot.'), 'Characters & Mascots');
  assert.equal(categorizeAvatarDecoration('Fantasy', 'Wizard Hat', 'A magical hat.'), 'Fantasy & Magic');
  assert.equal(categorizeAvatarDecoration('Cyberpunk', 'Digital Sunrise', 'A digital city.'), 'Sci-Fi & Tech');
  assert.equal(categorizeAvatarDecoration('Cozy Valley', 'Cozy Cat', 'A cat companion.'), 'Animals & Creatures');
  assert.equal(categorizeAvatarDecoration('Secret Garden', 'Blossomburst', 'A flower.'), 'Nature & Floral');
  assert.equal(categorizeAvatarDecoration('Breakfast', 'Morning Coffee', 'Coffee time.'), 'Food & Drink');
  assert.equal(categorizeAvatarDecoration('Nitro', 'Jet Ring', 'A pulse of energy.'), 'Aesthetic & Vibe');
});
