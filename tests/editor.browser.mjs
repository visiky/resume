import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const base = process.env.TEST_BASE_URL ?? 'http://127.0.0.1:5173';
const browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH } : {}) });
const key = 'myresume:draft:v1';
const errors = [];
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
page.on('pageerror', error => errors.push(error.message));
page.on('dialog', dialog => dialog.accept());
const frames = () => page.evaluate(async () => {
  // dnd-kit briefly suppresses clicks after a pointer drop.
  for (let i = 0; i < 5; i++) await new Promise(resolve => requestAnimationFrame(resolve));
});
const config = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)).data, key);
const field = label => page.locator('.resume-content').getByRole('textbox', { name: label, exact: true });
const edit = async (label, text, commit = 'Enter') => {
  await page.locator('.resume-content').getByRole('button', { name: `编辑${label}`, exact: true }).click();
  await field(label).fill(text);
  await field(label).press(commit);
};
const keyboardMove = async handle => {
  await handle.scrollIntoViewIfNeeded(); await handle.focus();
  await page.keyboard.press('Space'); await frames();
  await page.keyboard.press('ArrowDown');
  await page.waitForFunction(() => !!document.querySelector('.is-drop-target'));
  await frames();
  await page.keyboard.press('Space'); await frames();
};

try {
  await page.goto(base);
  await page.locator('.resume-content').waitFor();
  await edit('姓名', '测试用户');
  assert.equal((await config()).profile.name, '测试用户');
  await edit('姓名', '取消的姓名', 'Escape');
  assert.equal((await config()).profile.name, '测试用户');
  await page.locator('.resume-content').getByRole('button', { name: '编辑姓名', exact: true }).click();
  await field('姓名').fill('失焦保存');
  await page.locator('.brand-name').click();
  assert.equal((await config()).profile.name, '失焦保存');
  await page.locator('.resume-content').getByRole('button', { name: '编辑自我介绍', exact: true }).click();
  await field('自我介绍').fill('第一行');
  await field('自我介绍').press('End'); await field('自我介绍').press('Enter'); await field('自我介绍').pressSequentially('second line');
  assert.equal(await field('自我介绍').count(), 1);
  await page.locator('.brand-name').click();
  assert.equal((await config()).aboutme.aboutme_desc, '第一行\nsecond line');
  await page.locator('.resume-content').getByRole('button', { name: '编辑姓名', exact: true }).click();
  await field('姓名').fill('中文姓名');
  await field('姓名').dispatchEvent('keydown', { key: 'Enter', code: 'Enter', isComposing: true });
  assert.equal(await field('姓名').count(), 1);
  await field('姓名').press('Enter');
  await page.reload(); await page.locator('.resume-content').waitFor();
  assert.equal(await page.locator('.resume-content h1').innerText(), '中文姓名');
  await page.locator('[data-section="skillList"]').click();
  assert.equal(await page.locator('[data-section="skillList"] .inline-field.is-empty').count(), 0);
  assert.equal(await page.locator('.resume-content input[type="range"]').count(), 0);
  await page.locator('[data-section="skillList"] .skill-entry').first().getByRole('button', { name: '设置掌握程度为 60%', exact: true }).click();
  assert.equal((await config()).skillList[0].skill_level, 60);
  const awardSection = page.locator('[data-section="awardList"]');
  await awardSection.locator('.add-entry').click();
  const newAward = awardSection.locator('.resume-entry').last();
  await newAward.getByRole('button', { name: '编辑奖项内容', exact: true }).click();
  await newAward.locator('input.inline-input').fill('新增奖项');
  await newAward.getByRole('button', { name: '编辑获奖时间', exact: true }).click();
  await field('获奖时间').fill('每周一上午，每周二全天，每周三上午，每周四全天');
  await page.locator('.brand-name').click();
  const awardItems = (await config()).awardList;
  assert.equal(awardItems.at(-1).award_info, '新增奖项');
  assert.equal(awardItems.at(-1).award_time, '每周一上午，每周二全天，每周三上午，每周四全天');
  const awardHeadingHeights = await awardSection.locator('.entry-heading').evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().height));
  assert.equal(awardHeadingHeights.every(height => height < 30), true, 'long award times should stay on one compact row');
  console.log('PASS inline edit / Escape / blur / multiline / IME / reload');

  await keyboardMove(page.getByRole('button', { name: '拖动教育背景', exact: true }));
  assert.equal((await config()).sectionOrder[0], 'workList');
  await keyboardMove(page.locator('[data-section="skillList"] .drag-handle').first());
  assert.equal((await config()).skillList[0].skill_name, 'React');
  const handles = page.locator('[data-section="skillList"] .drag-handle');
  await handles.first().scrollIntoViewIfNeeded();
  await page.locator('[data-section="skillList"] .entry-sortable').first().hover();
  const a = await handles.first().boundingBox(); const b = await handles.nth(1).boundingBox();
  await page.mouse.move(a.x + 10, a.y + 10); await page.mouse.down();
  await page.mouse.move(a.x + 10, a.y + 18, { steps: 3 }); await frames();
  await page.mouse.move(b.x + 10, b.y + 16, { steps: 12 }); await page.mouse.up(); await frames();
  assert.equal((await config()).skillList[0].skill_name, 'TypeScript / JavaScript');
  console.log('PASS section and entry keyboard sorting / pointer sorting');

  await page.getByRole('tab', { name: '内容', exact: true }).click();
  await page.getByRole('button', { name: '添加区块', exact: true }).click();
  await page.getByLabel('区块名称', { exact: true }).first().fill('研究成果');
  await page.getByRole('button', { name: '添加区块', exact: true }).last().click();
  const custom = (await config()).customSections[0].id;
  await edit('标题', '论文一');
  await page.locator(`[data-section="${custom}"]`).getByRole('button', { name: '添加条目', exact: true }).click();
  assert.equal((await config()).customSections[0].items.length, 2);
  await page.getByRole('button', { name: '隐藏研究成果', exact: true }).click();
  assert.equal(await page.locator(`[data-section="${custom}"]`).count(), 0);
  await page.getByRole('button', { name: '显示研究成果', exact: true }).click();
  assert.equal(await page.locator(`[data-section="${custom}"]`).count(), 1);
  await page.locator(`[data-section="${custom}"]`).getByRole('button', { name: '删除条目', exact: true }).last().click();
  assert.equal((await config()).customSections[0].items.length, 1);
  await page.getByRole('button', { name: '添加区块', exact: true }).click();
  await page.locator('#new-section-title').fill('兴趣方向'); await page.locator('#new-section-type').selectOption('text');
  await page.getByRole('button', { name: '添加区块', exact: true }).last().click();
  const textId = (await config()).customSections[1].id;
  await page.locator(`[data-section="${textId}"]`).getByRole('button', { name: '编辑内容', exact: true }).click();
  await field('内容').fill('图形学与可视化'); await page.locator('.brand-name').click();
  assert.equal(await page.locator(`[data-section="${textId}"]`).getByRole('button', { name: '添加条目', exact: true }).count(), 0);
  await page.getByRole('button', { name: '删除兴趣方向', exact: true }).click();
  assert.equal((await config()).customSections.length, 1);
  console.log('PASS custom list / text section / show-hide / delete');

  await page.getByRole('tab', { name: '外观', exact: true }).click();
  await page.getByLabel('主题色', { exact: true }).fill('#16766b');
  assert.equal((await config()).theme.color, '#16766b');
  await page.locator('input[type=file][accept="image/*"]').setInputFiles({ name: 'avatar.png', mimeType: 'image/png',
    buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l1cAAAAASUVORK5CYII=', 'base64') });
  await page.waitForFunction(() => document.querySelector('.resume-avatar')?.naturalWidth > 0);
  assert.equal((await config()).avatar.hidden, false);
  await page.getByRole('button', { name: '清除头像', exact: true }).click();
  assert.equal(await page.locator('.resume-avatar').count(), 0);
  await page.getByRole('tab', { name: '内容', exact: true }).click();
  console.log('PASS theme / avatar upload and removal');

  await page.getByRole('button', { name: '预览', exact: true }).click();
  assert.equal(await page.locator('.editor-sidebar').count(), 0);
  assert.equal(await page.locator('.resume-content .inline-field').count(), 0);
  assert.equal(await page.locator('.resume-content .drag-handle').count(), 0);
  await page.getByRole('button', { name: '编辑', exact: true }).click();
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: '导出 JSON', exact: true }).click();
  const download = await downloadPromise;
  const { readFile } = await import('node:fs/promises');
  const payload = JSON.parse(await readFile(await download.path(), 'utf8'));
  assert.equal(payload.customSections[0].items[0].title, '论文一');
  const beforeImport = await config();
  await page.locator('input[type=file][accept=".json,application/json"]').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{"profile":[]}') });
  await page.getByText('配置文件无效，当前简历未更改', { exact: true }).waitFor();
  assert.deepEqual(await config(), beforeImport);
  await page.locator('input[type=file][accept=".json,application/json"]').setInputFiles({ name: 'resume.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(payload)) });
  await page.getByText('已导入简历', { exact: true }).waitFor();
  assert.equal((await config()).customSections[0].items[0].title, '论文一');
  console.log('PASS preview / JSON download / invalid import / round-trip');

  const sharedPayload = { ...payload, profile: { name: '分享用户' } };
  const shareUrl = await page.evaluate(async payload => {
    const { buildShareUrl } = await import('/src/lib/share.ts');
    return buildShareUrl(JSON.stringify(payload));
  }, sharedPayload);
  assert.equal(new URL(shareUrl).searchParams.get('mode'), 'read');
  const localBeforeShare = await config();
  await page.goto(shareUrl); await page.locator('.resume-content').waitFor();
  assert.equal(await page.locator('.resume-content h1').innerText(), '分享用户');
  assert.deepEqual(await config(), localBeforeShare);
  await page.getByRole('button', { name: '编辑', exact: true }).click();
  await edit('姓名', '分享副本');
  assert.equal(new URL(page.url()).searchParams.has('data'), false);
  await page.reload(); await page.locator('.resume-content').waitFor();
  assert.equal(await page.locator('.resume-content h1').innerText(), '分享副本');
  console.log('PASS share URL / local draft isolation / editable share copy');

  await mkdir('.cache/editor-qa', { recursive: true });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: '.cache/editor-qa/desktop.png', fullPage: true });
  await page.emulateMedia({ media: 'print' });
  assert.equal(await page.locator('.app-header').isVisible(), false);
  assert.equal(await page.locator('.editor-sidebar').isVisible(), false);
  assert.equal(await page.locator('.drag-handle').first().isVisible(), false);
  assert.equal(await page.locator('.resume-content .is-empty').count() === 0 || !(await page.locator('.resume-content .is-empty').first().isVisible()), true);
  await page.emulateMedia({ media: 'screen' });
  await page.locator('.resume-content').getByRole('button', { name: '编辑姓名', exact: true }).click();
  await field('姓名').fill('打印前自动提交');
  await page.emulateMedia({ media: null });
  await page.pdf({ path: '.cache/editor-qa/resume.pdf', preferCSSPageSize: true });
  assert.equal((await config()).profile.name, '打印前自动提交');
  await page.emulateMedia({ media: 'screen' });
  for (const width of [1280, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 }); await frames();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `overflow at ${width}`);
    const overflowingText = await page.locator('.resume-content .resume-field').evaluateAll(nodes => nodes.filter(n => n.scrollWidth > n.clientWidth + 1).map(n => n.textContent));
    assert.deepEqual(overflowingText, [], `text overflow at ${width}`);
    if (width < 768) assert.equal(await page.locator('.resume-content .inline-field').count(), 0);
    await page.screenshot({ path: `.cache/editor-qa/width-${width}.png`, fullPage: true });
  }
  console.log('PASS print control isolation / PDF / responsive widths 320-1440');

  const corrupt = await browser.newContext();
  await corrupt.addInitScript(key => localStorage.setItem(key, '{broken'), key);
  const corruptPage = await corrupt.newPage(); await corruptPage.goto(base); await corruptPage.locator('.resume-content').waitFor();
  assert.equal(await corruptPage.locator('.resume-content h1').innerText(), '姓名');
  assert.equal(await corruptPage.evaluate(key => localStorage.getItem(key), key), '{broken');
  await corrupt.close();
  const blocked = await browser.newContext();
  await blocked.addInitScript(() => { Storage.prototype.setItem = () => { throw new DOMException('quota', 'QuotaExceededError'); }; });
  const blockedPage = await blocked.newPage(); await blockedPage.goto(base); await blockedPage.locator('.resume-content').waitFor();
  await blockedPage.getByRole('button', { name: '编辑姓名', exact: true }).click();
  await blockedPage.locator('.resume-content input').first().fill('无法保存'); await blockedPage.locator('.resume-content input').first().press('Enter');
  await blockedPage.getByText('保存失败，请导出 JSON', { exact: true }).waitFor();
  await blocked.close();
  assert.deepEqual(errors, []);
  console.log('PASS corrupt draft recovery / quota warning / no browser errors');
} finally {
  await browser.close();
}
