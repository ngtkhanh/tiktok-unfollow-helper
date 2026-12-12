const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  normalizeUsername,
  parseWhitelist,
  classifyAccountButton,
} = require('../src/core/classifier.js');

describe('normalizeUsername', () => {
  it('strips leading @, whitespace, query params, and lowercases', () => {
    assert.equal(normalizeUsername('  @Alice.TikTok  '), 'alice.tiktok');
    assert.equal(normalizeUsername('https://www.tiktok.com/@Bob_99?lang=en'), 'bob_99');
    assert.equal(normalizeUsername('/@charlie/'), 'charlie');
    assert.equal(normalizeUsername(''), '');
    assert.equal(normalizeUsername(null), '');
  });
});

describe('parseWhitelist', () => {
  it('parses newline, comma, and space separated usernames into a normalized Set', () => {
    const set = parseWhitelist('@Alice\nbob_1, https://www.tiktok.com/@Charlie\n  @ALICE ');
    assert.deepEqual([...set].sort(), ['alice', 'bob_1', 'charlie']);
  });
});

describe('classifyAccountButton', () => {
  it('keeps mutual accounts labeled Friends or Bạn bè', () => {
    assert.deepEqual(
      classifyAccountButton({ buttonText: 'Friends', username: 'user1', whitelistSet: new Set() }),
      { action: 'keep', reason: 'mutual', normalizedUsername: 'user1' }
    );
    assert.deepEqual(
      classifyAccountButton({ buttonText: ' Bạn bè ', username: '@user2', whitelistSet: new Set() }),
      { action: 'keep', reason: 'mutual', normalizedUsername: 'user2' }
    );
  });

  it('targets non-mutual accounts labeled Following or Đang follow', () => {
    assert.deepEqual(
      classifyAccountButton({ buttonText: 'Following', username: '@target1', whitelistSet: new Set() }),
      { action: 'unfollow', reason: 'non_mutual', normalizedUsername: 'target1' }
    );
    assert.deepEqual(
      classifyAccountButton({ buttonText: 'Đang follow', username: 'target2', whitelistSet: new Set() }),
      { action: 'unfollow', reason: 'non_mutual', normalizedUsername: 'target2' }
    );
  });

  it('keeps whitelisted accounts even when button says Following', () => {
    const whitelistSet = parseWhitelist('@vip_creator');
    assert.deepEqual(
      classifyAccountButton({ buttonText: 'Following', username: '@VIP_Creator', whitelistSet }),
      { action: 'keep', reason: 'whitelisted', normalizedUsername: 'vip_creator' }
    );
  });

  it('skips already unfollowed or requested accounts', () => {
    assert.deepEqual(
      classifyAccountButton({ buttonText: 'Follow', username: 'u1', whitelistSet: new Set() }),
      { action: 'skip', reason: 'already_unfollowed', normalizedUsername: 'u1' }
    );
    assert.deepEqual(
      classifyAccountButton({ buttonText: 'Requested', username: 'u2', whitelistSet: new Set() }),
      { action: 'skip', reason: 'requested', normalizedUsername: 'u2' }
    );
  });

  it('skips unknown or ambiguous labels safely', () => {
    assert.deepEqual(
      classifyAccountButton({ buttonText: 'Follow back', username: 'u3', whitelistSet: new Set() }),
      { action: 'keep', reason: 'mutual', normalizedUsername: 'u3' }
    );
    assert.deepEqual(
      classifyAccountButton({ buttonText: 'Following back', username: 'u4', whitelistSet: new Set() }),
      { action: 'skip', reason: 'unknown_label', normalizedUsername: 'u4' }
    );
    assert.deepEqual(
      classifyAccountButton({ buttonText: '', username: 'u5', whitelistSet: new Set() }),
      { action: 'skip', reason: 'unknown_label', normalizedUsername: 'u5' }
    );
  });

  it('skips when username is missing and whitelist is non-empty to prevent accidental unfollow', () => {
    const whitelistSet = parseWhitelist('@vip');
    assert.deepEqual(
      classifyAccountButton({ buttonText: 'Following', username: '', whitelistSet }),
      { action: 'skip', reason: 'missing_username_with_whitelist', normalizedUsername: '' }
    );
  });
});
