import { expect, test } from '@playwright/test';
import { zipSync } from 'fflate';

const VIEWPORTS = [
  { name: 'Compact mobile', width: 320, height: 568 },
  { name: 'Standard mobile', width: 360, height: 800 },
  { name: 'Large mobile 390', width: 390, height: 844 },
  { name: 'Large mobile 430', width: 430, height: 932 },
  { name: 'Small tablet', width: 600, height: 960 },
  { name: 'Tablet portrait', width: 768, height: 1024 },
  { name: 'Tablet landscape', width: 1024, height: 768 },
  { name: 'Small laptop', width: 1280, height: 720 },
  { name: 'Desktop', width: 1366, height: 768 },
  { name: 'Full HD', width: 1920, height: 1080 },
  { name: '2K desktop', width: 2560, height: 1440 },
  { name: '4K desktop', width: 3840, height: 2160 },
  { name: 'Ultrawide', width: 3440, height: 1440 },
];

function createWavBuffer(samples = 4000): Buffer {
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

test.describe('Universal Responsive Matrix (13 Viewports)', () => {
  for (const vp of VIEWPORTS) {
    test(`${vp.name} (${vp.width}x${vp.height}) has zero overflow and accessible controls`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/');

      // Import a track with a very long title
      await page.getByRole('button', { name: /Import/i }).first().click();
      const zipBytes = zipSync({
        'Long Artist Name/Long Album/Very Long Track Title That Must Not Overflow Or Clip On Compact Screens.wav':
          new Uint8Array(createWavBuffer()),
      });
      await page.getByTestId('zip-file-input').setInputFiles({
        name: 'responsive-test.zip',
        mimeType: 'application/zip',
        buffer: Buffer.from(zipBytes),
      });
      await expect(page.getByText('Import complete')).toBeVisible({ timeout: 15000 });

      // Go to All Songs and start playback
      await page.getByRole('button', { name: 'View Library' }).click();
      await expect(page.getByText(/Very Long Track Title/i)).toBeVisible();
      await page.getByRole('button', { name: /Play Very Long Track Title/i }).first().click();

      // Verify MiniPlayer is visible and within viewport bounds
      const miniPlayer = page.getByRole('region', { name: 'Mini music player' });
      await expect(miniPlayer).toBeVisible();
      const box = await miniPlayer.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(vp.width + 1);
      expect(box!.y + box!.height).toBeLessThanOrEqual(vp.height + 1);

      // Verify no horizontal overflow on Songs page
      const overflowSongs = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth
      );
      expect(overflowSongs).toBe(false);

      // Open Now Playing + 10-band EQ and verify zero overflow
      await page.getByRole('button', { name: 'Open Now Playing screen' }).click();
      await expect(page.getByRole('dialog', { name: 'Now Playing' })).toBeVisible();
      await page.getByRole('button', { name: 'Equalizer and DSP' }).click();
      await page.getByLabel('Equalizer band count').selectOption('10');
      const overflowNp = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth
      );
      expect(overflowNp).toBe(false);

      if ([320, 768, 1280, 3440].includes(vp.width)) {
        await page.screenshot({
          path: `C:/Users/yates/.gemini/antigravity/brain/8831b9ee-71c7-477d-83e9-277b54783bd5/scratch/vp-${vp.width}.png`,
        });
      }

      await page.getByRole('button', { name: 'Minimize Now Playing' }).click();
    });
  }
});
