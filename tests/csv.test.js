const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { buildExportCsv } = require('../src/core/csv.js');

describe('buildExportCsv', () => {
  it('formats header and rows cleanly while neutralizing CSV formula prefixes', () => {
    const csv = buildExportCsv([
      {
        username: 'alice',
        displayName: 'Alice, "Boss"',
        status: 'unfollowed',
        timestamp: '2026-12-12T07:00:00.000Z',
      },
      {
        username: 'evil',
        displayName: '=CMD()',
        status: 'unfollowed',
        timestamp: '2026-12-12T07:01:00.000Z',
      },
    ]);
    const lines = csv.split('\r\n');
    assert.equal(lines[0], 'username,display_name,profile_url,status,timestamp');
    assert.equal(
      lines[1],
      'alice,"Alice, ""Boss""",https://www.tiktok.com/@alice,unfollowed,2026-12-12T07:00:00.000Z'
    );
    assert.equal(
      lines[2],
      'evil,\'=CMD(),https://www.tiktok.com/@evil,unfollowed,2026-12-12T07:01:00.000Z'
    );
  });
});
