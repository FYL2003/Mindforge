/**
 * rollback.js  —  Restore MindForge localStorage from a backup JSON file
 *
 * Usage (paste into browser DevTools console on the MindForge tab):
 *
 *   1. Copy the entire contents of this file
 *   2. Open your browser DevTools on the MindForge tab (F12)
 *   3. Paste into the Console tab and press Enter
 *   4. A file picker will open — select your mindforge-backup-*.json file
 *   5. Confirm the import when prompted
 *
 * What it does:
 *   - Reads the backup JSON produced by the DataMigration wizard
 *   - Writes lfa_decks, lfa_flashcards, lfa_sessions back to localStorage
 *   - Does NOT touch PocketBase — rollback is purely client-side
 *   - After running, set VITE_BACKEND=localStorage and rebuild (or just
 *     reload if you never changed the env var)
 */

(function restoreMindForgeBackup() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json,application/json';

  input.onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    let backup;
    try {
      const text = await file.text();
      backup = JSON.parse(text);
    } catch {
      alert('❌ Could not parse the backup file. Make sure you selected the correct .json file.');
      return;
    }

    const { decks = [], cards = [], sessions = [] } = backup;

    // Validate structure
    if (!Array.isArray(decks) || !Array.isArray(cards) || !Array.isArray(sessions)) {
      alert('❌ Backup file is missing expected arrays (decks, cards, sessions).');
      return;
    }

    const msg = [
      `About to restore:`,
      `  • ${decks.length} decks`,
      `  • ${cards.length} flashcards`,
      `  • ${sessions.length} study sessions`,
      ``,
      `This will OVERWRITE your current localStorage data.`,
      `Continue?`,
    ].join('\n');

    if (!confirm(msg)) {
      console.log('Rollback cancelled.');
      return;
    }

    try {
      localStorage.setItem('lfa_decks',      JSON.stringify(decks));
      localStorage.setItem('lfa_flashcards', JSON.stringify(cards));
      localStorage.setItem('lfa_sessions',   JSON.stringify(sessions));

      alert([
        '✅ Rollback complete!',
        '',
        `Restored: ${decks.length} decks, ${cards.length} cards, ${sessions.length} sessions`,
        '',
        'If VITE_BACKEND is set to "pocketbase", set it back to "localStorage" and rebuild.',
        'Then reload the page.',
      ].join('\n'));

      console.log('MindForge rollback complete.', { decks: decks.length, cards: cards.length, sessions: sessions.length });
    } catch (err) {
      alert(`❌ Failed to write to localStorage: ${err.message}`);
    }
  };

  input.click();
})();
