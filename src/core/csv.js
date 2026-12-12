(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.TikTokHelper = root.TikTokHelper || {};
  root.TikTokHelper.csv = api;
})(typeof globalThis !== 'undefined' ? globalThis : self, function () {
  function sanitizeCell(value) {
    let str = value == null ? '' : String(value);
    // Neutralize spreadsheet formula prefixes to prevent CSV injection.
    if (/^[=+\-@\t\r]/.test(str)) {
      str = "'" + str;
    }
    if (/[",\r\n]/.test(str)) {
      return '"' + str.replace(/"/g, '""') + '"';
    }
    return str;
  }

  /**
   * Serializes unfollow history entries into RFC-4180 CSV with CRLF line endings.
   */
  function buildExportCsv(history) {
    const header = 'username,display_name,profile_url,status,timestamp';
    const rows = [header];
    for (const item of Array.isArray(history) ? history : []) {
      const username = (item && item.username ? String(item.username) : '').replace(/^@+/, '');
      const displayName = item && item.displayName ? item.displayName : username;
      const profileUrl = username ? `https://www.tiktok.com/@${username}` : '';
      const status = item && item.status ? item.status : 'unfollowed';
      const timestamp = item && item.timestamp ? item.timestamp : '';
      rows.push(
        [
          sanitizeCell(username),
          sanitizeCell(displayName),
          sanitizeCell(profileUrl),
          sanitizeCell(status),
          sanitizeCell(timestamp),
        ].join(',')
      );
    }
    return rows.join('\r\n');
  }

  return {
    buildExportCsv,
  };
});
