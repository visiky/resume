import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { firefox, webkit } from 'playwright';

const base = process.env.TEST_BASE_URL ?? 'http://127.0.0.1:5173';
const key = 'myresume:draft:v1';

for (const [name, browserType] of [['firefox', firefox], ['webkit', webkit]]) {
  const browser = await browserType.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(`${base}/?mode=edit`);
  const resume = page.locator('.resume-content:not(.resume-measure)');
  await resume.first().waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${name} desktop overflow`);

  const editName = async (value) => {
    await resume.getByRole('button', { name: '编辑姓名', exact: true }).click();
    const input = resume.getByRole('textbox', { name: '姓名', exact: true });
    await input.fill(value);
    await input.press('Enter');
    await page.getByText('已自动保存', { exact: true }).waitFor();
  };
  await editName('跨引擎版本一');
  await editName('跨引擎版本二');

  await page.locator('.more-menu > summary').click();
  await page.getByRole('button', { name: /保存历史/ }).click();
  const historyDialog = page.getByRole('dialog', { name: '保存历史' });
  await historyDialog.waitFor();
  const historyBox = await historyDialog.boundingBox();
  assert.ok(historyBox && historyBox.x > 0 && historyBox.y > 0
    && historyBox.x + historyBox.width < 1440 && historyBox.y + historyBox.height < 1000,
  `${name} history dialog stays in viewport`);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('dialog.history-dialog')?.hasAttribute('open'));

  const secondPage = await context.newPage();
  await secondPage.goto(`${base}/?mode=edit`);
  const secondResume = secondPage.locator('.resume-content:not(.resume-measure)');
  await secondResume.first().waitFor();
  await secondResume.getByRole('button', { name: '编辑姓名', exact: true }).click();
  await secondResume.getByRole('textbox', { name: '姓名', exact: true }).fill('冲突中未提交');
  await page.evaluate(key => {
    const draft = JSON.parse(localStorage.getItem(key));
    draft.data.profile.name = '另一标签页保存';
    draft.revision = (draft.revision ?? 0) + 1;
    draft.updatedAt = new Date().toISOString();
    localStorage.setItem(key, JSON.stringify(draft));
  }, key);
  await secondPage.getByText('草稿冲突：另一标签页已有更新，请导出当前内容或刷新', { exact: true }).waitFor();
  const downloadPromise = secondPage.waitForEvent('download');
  await secondPage.getByRole('button', { name: '导出当前 JSON', exact: true }).click();
  const payload = JSON.parse(await readFile(await (await downloadPromise).path(), 'utf8'));
  assert.equal(payload.profile.name, '冲突中未提交', `${name} conflict export keeps active input`);
  await secondPage.close();

  await page.getByRole('button', { name: '预览', exact: true }).click();
  await page.emulateMedia({ media: 'print' });
  assert.equal(await page.locator('.app-header').isVisible(), false, `${name} print hides header`);
  assert.equal(await page.locator('.editor-sidebar').isVisible(), false, `${name} print hides sidebar`);
  assert.deepEqual(errors, [], `${name} page errors`);
  await context.close();
  await browser.close();
  console.log(`PASS ${name} desktop smoke`);
}
