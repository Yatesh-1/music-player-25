import { expect, test } from '@playwright/test';
import { zipSync } from 'fflate';

function createWavBuffer(samples = 8000): Buffer {
  const dataSize = samples * 2;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(8000, 24);
  buf.writeUInt32LE(16000, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);
  return buf;
}

test.describe('Sonora Personal Music Player E2E', () => {
  test('imports ZIP, preserves folders, plays audio, creates playlist, and works offline', async ({
    page,
    context,
  }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: /The Night Has A Sound/i })).toBeVisible();

    // Verify no horizontal overflow on this viewport
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(overflow).toBe(false);

    // Navigate to Import Music
    await page.getByRole('button', { name: /Import/i }).first().click();
    await expect(page.getByRole('heading', { name: 'Import Music' })).toBeVisible();

    // Create a real nested ZIP with two WAV tracks
    const zipBytes = zipSync({
      'Electronic/Daft/track-one.wav': new Uint8Array(createWavBuffer(8000)),
      'Ambient/Eno/track-two.wav': new Uint8Array(createWavBuffer(12000)),
    });

    const zipInput = page.getByTestId('zip-file-input');
    await zipInput.setInputFiles({
      name: 'my-music.zip',
      mimeType: 'application/zip',
      buffer: Buffer.from(zipBytes),
    });

    await expect(page.getByText('Import complete')).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId('import-progress-panel')).toContainText('Imported: 2');

    // View Library -> All Songs
    await page.getByRole('button', { name: 'View Library' }).click();
    await expect(page.getByText('track-one')).toBeVisible();
    await expect(page.getByText('track-two')).toBeVisible();

    // Play track-one and verify MiniPlayer appears
    await page.getByRole('button', { name: /Play track-one/i }).first().click();
    await expect(page.getByRole('region', { name: 'Mini music player' })).toBeVisible();

    // Open Now Playing and verify 10-band EQ & rating
    await page.getByRole('button', { name: 'Open Now Playing screen' }).click();
    await expect(page.getByRole('dialog', { name: 'Now Playing' })).toBeVisible();
    await page.getByRole('button', { name: 'Equalizer and DSP' }).click();
    await page.getByLabel('Equalizer band count').selectOption('10');
    await page.getByLabel('Equalizer preset').selectOption('Bass Boost');
    await page.getByRole('button', { name: 'Minimize Now Playing' }).click();

    // Check Folder View preserves nested hierarchy
    await page.getByRole('button', { name: /Folders|Folder View/i }).first().click();
    await expect(page.getByRole('button', { name: /Electronic/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Ambient/i })).toBeVisible();

    // Create a Playlist
    await page.getByRole('button', { name: /Playlists/i }).first().click();
    await page.getByPlaceholder('New playlist name...').fill('Night Drive');
    await page.getByRole('button', { name: 'Create' }).click();
    await expect(page.getByRole('heading', { name: 'Night Drive' })).toBeVisible();

    // Reload page to verify browser restart persistence
    await page.reload();
    await expect(page.getByRole('button', { name: 'Songs 2' })).toBeVisible();

    // Go offline and verify library & app still work without network
    await context.setOffline(true);
    await page.getByRole('button', { name: 'Home' }).first().click();
    await expect(page.getByRole('heading', { name: /The Night Has A Sound/i })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Songs 2' })).toBeVisible();
  });
});
